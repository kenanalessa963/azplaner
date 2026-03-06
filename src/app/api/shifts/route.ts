import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';

// GET /api/shifts - List all planned shifts
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const contractId = searchParams.get('contractId');
    const employeeId = searchParams.get('employeeId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    // Employees can only see their own shifts
    if (!isAdmin(user)) {
      where.employeeId = user.userId;
    } else if (employeeId) {
      where.employeeId = employeeId;
    }

    if (contractId) {
      where.contractId = contractId;
    }

    if (startDate || endDate) {
      where.plannedStart = {};
      if (startDate) {
        (where.plannedStart as Record<string, Date>).gte = new Date(startDate);
      }
      if (endDate) {
        (where.plannedStart as Record<string, Date>).lte = new Date(endDate);
      }
    }

    const [shifts, total] = await Promise.all([
      db.plannedShift.findMany({
        where,
        include: {
          contract: {
            select: {
              id: true,
              companyName: true,
              locationName: true,
              clientHourlyRate: true,
            },
          },
          employee: {
            select: {
              id: true,
              fullName: true,
              username: true,
            },
          },
          timeEntry: {
            select: {
              id: true,
              status: true,
              workedMinutes: true,
              differenceMinutes: true,
            },
          },
        },
        orderBy: { plannedStart: 'desc' },
        skip,
        take: limit,
      }),
      db.plannedShift.count({ where }),
    ]);

    return NextResponse.json({
      shifts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get shifts error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/shifts - Create new planned shift (admin only)
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const {
      contractId,
      employeeId,
      plannedStart,
      plannedEnd,
      employeeHourlyRate,
      breakMinutes,
    } = body;

    if (!contractId || !employeeId || !plannedStart || !plannedEnd) {
      return NextResponse.json(
        { error: 'Contract, employee, start time, and end time are required' },
        { status: 400 }
      );
    }

    if (!employeeHourlyRate || employeeHourlyRate <= 0) {
      return NextResponse.json(
        { error: 'Valid hourly rate is required' },
        { status: 400 }
      );
    }

    const startDate = new Date(plannedStart);
    const endDate = new Date(plannedEnd);
    const breakMin = breakMinutes || 0;

    // Calculate planned minutes
    const plannedMinutes = Math.floor((endDate.getTime() - startDate.getTime()) / 60000) - breakMin;

    const shift = await db.plannedShift.create({
      data: {
        contractId,
        employeeId,
        plannedStart: startDate,
        plannedEnd: endDate,
        employeeHourlyRate: parseFloat(employeeHourlyRate.toString()),
        breakMinutes: breakMin,
        plannedMinutes,
      },
      include: {
        contract: {
          select: {
            companyName: true,
            locationName: true,
          },
        },
        employee: {
          select: {
            fullName: true,
          },
        },
      },
    });

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.userId,
        action: 'create',
        entityType: 'PlannedShift',
        entityId: shift.id,
        newValue: JSON.stringify({
          contractId,
          employeeId,
          plannedStart: startDate,
          plannedEnd: endDate,
          plannedMinutes,
          hourlyRate: employeeHourlyRate,
        }),
      },
    });

    return NextResponse.json({
      message: 'Shift created successfully',
      shift,
    });
  } catch (error) {
    console.error('Create shift error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
