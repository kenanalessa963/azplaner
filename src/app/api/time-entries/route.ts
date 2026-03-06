import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  findMatchingShift,
  updateContractHours,
  calculateTimeEntryMetrics,
} from '@/services/shiftMatching';

// GET /api/time-entries - List all time entries
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const employeeId = searchParams.get('employeeId');
    const contractId = searchParams.get('contractId');
    const status = searchParams.get('status');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    // Employees can only see their own time entries
    if (!isAdmin(user)) {
      where.employeeId = user.userId;
    } else if (employeeId) {
      where.employeeId = employeeId;
    }

    if (contractId) {
      where.contractId = contractId;
    }

    if (status) {
      where.status = status;
    }

    if (startDate || endDate) {
      where.actualStart = {};
      if (startDate) {
        (where.actualStart as Record<string, Date>).gte = new Date(startDate);
      }
      if (endDate) {
        (where.actualStart as Record<string, Date>).lte = new Date(endDate);
      }
    }

    const [timeEntries, total] = await Promise.all([
      db.timeEntry.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              username: true,
            },
          },
          contract: {
            select: {
              id: true,
              companyName: true,
              locationName: true,
              clientHourlyRate: true,
            },
          },
          shift: {
            select: {
              id: true,
              plannedStart: true,
              plannedEnd: true,
              plannedMinutes: true,
              employeeHourlyRate: true,
            },
          },
        },
        orderBy: { actualStart: 'desc' },
        skip,
        take: limit,
      }),
      db.timeEntry.count({ where }),
    ]);

    return NextResponse.json({
      timeEntries,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get time entries error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/time-entries - Create new time entry
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      contractId,
      actualStart,
      actualEnd,
      breakMinutes,
      employeeId,
      hourlyRate, // Optional: manual hourly rate for unassigned entries
    } = body;

    // Determine employee ID - employees can only submit for themselves
    const targetEmployeeId = isAdmin(user) ? (employeeId || user.userId) : user.userId;

    if (!contractId || !actualStart || !actualEnd) {
      return NextResponse.json(
        { error: 'Contract, start time, and end time are required' },
        { status: 400 }
      );
    }

    const startDate = new Date(actualStart);
    const endDate = new Date(actualEnd);
    const breakMin = breakMinutes || 0;

    // Get contract info
    const contract = await db.contract.findUnique({
      where: { id: contractId },
    });

    if (!contract) {
      return NextResponse.json(
        { error: 'Contract not found' },
        { status: 404 }
      );
    }

    // First, calculate basic metrics to get worked minutes
    const workedMinutes = Math.floor(
      (endDate.getTime() - startDate.getTime()) / 60000
    ) - breakMin;
    const workedHoursDecimal = workedMinutes / 60;

    // Find matching shift
    const matchResult = await findMatchingShift(
      targetEmployeeId,
      contractId,
      startDate,
      workedMinutes
    );

    // Determine hourly rate
    let employeeHourlyRate: number;
    if (matchResult.shiftId && matchResult.employeeHourlyRate) {
      // Use rate from matched shift
      employeeHourlyRate = matchResult.employeeHourlyRate;
    } else if (hourlyRate) {
      // Use manually provided rate for unassigned entries
      employeeHourlyRate = parseFloat(hourlyRate);
    } else {
      // No rate available
      return NextResponse.json(
        { error: 'Hourly rate is required for unassigned time entries. No matching shift found.' },
        { status: 400 }
      );
    }

    // Calculate financial metrics with the determined rate
    const metrics = calculateTimeEntryMetrics(
      startDate,
      endDate,
      breakMin,
      employeeHourlyRate,
      contract.clientHourlyRate
    );

    // Create time entry
    const timeEntry = await db.timeEntry.create({
      data: {
        employeeId: targetEmployeeId,
        contractId,
        actualStart: startDate,
        actualEnd: endDate,
        breakMinutes: breakMin,
        workedMinutes: metrics.workedMinutes,
        workedHoursDecimal: metrics.workedHoursDecimal,
        linkedShiftId: matchResult.shiftId,
        plannedMinutes: matchResult.plannedMinutes,
        differenceMinutes: matchResult.differenceMinutes,
        employeeHourlyRate: employeeHourlyRate,
        employeePayment: metrics.employeePayment,
        clientRevenueGenerated: metrics.clientRevenueGenerated,
        status: matchResult.status,
      },
      include: {
        employee: {
          select: { fullName: true },
        },
        contract: {
          select: { companyName: true },
        },
      },
    });

    // Update contract hours
    await updateContractHours(contractId, metrics.workedHoursDecimal);

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.userId,
        action: 'create',
        entityType: 'TimeEntry',
        entityId: timeEntry.id,
        newValue: JSON.stringify({
          employeeId: targetEmployeeId,
          contractId,
          actualStart: startDate,
          actualEnd: endDate,
          workedHours: metrics.workedHoursDecimal,
          hourlyRate: employeeHourlyRate,
          status: matchResult.status,
        }),
      },
    });

    return NextResponse.json({
      message: 'Time entry created successfully',
      timeEntry,
    });
  } catch (error) {
    console.error('Create time entry error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
