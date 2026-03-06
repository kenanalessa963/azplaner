import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';

// GET /api/contracts - List all contracts
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const search = searchParams.get('search');

    const where: Record<string, unknown> = {};

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { companyName: { contains: search } },
        { locationName: { contains: search } },
      ];
    }

    const contracts = await db.contract.findMany({
      where,
      include: {
        _count: {
          select: {
            plannedShifts: true,
            timeEntries: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Calculate additional metrics for each contract
    const contractsMetrics = await Promise.all(
      contracts.map(async (contract) => {
        // Get total revenue generated from time entries
        const revenueResult = await db.timeEntry.aggregate({
          where: { contractId: contract.id },
          _sum: { clientRevenueGenerated: true },
        });

        // Get total payroll cost from time entries
        const payrollResult = await db.timeEntry.aggregate({
          where: { contractId: contract.id },
          _sum: { employeePayment: true },
        });

        return {
          ...contract,
          totalRevenueGenerated: revenueResult._sum.clientRevenueGenerated || 0,
          totalPayrollCost: payrollResult._sum.employeePayment || 0,
          netProfit:
            (revenueResult._sum.clientRevenueGenerated || 0) -
            (payrollResult._sum.employeePayment || 0),
        };
      })
    );

    return NextResponse.json({ contracts: contractsMetrics });
  } catch (error) {
    console.error('Get contracts error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/contracts - Create new contract (admin only)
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
      companyName,
      locationName,
      clientHourlyRate,
      totalContractedHours,
      startDate,
      endDate,
      notes,
    } = body;

    if (!companyName || !clientHourlyRate || !totalContractedHours) {
      return NextResponse.json(
        { error: 'Company name, hourly rate, and contracted hours are required' },
        { status: 400 }
      );
    }

    const expectedTotalRevenue = clientHourlyRate * totalContractedHours;

    const contract = await db.contract.create({
      data: {
        companyName,
        locationName: locationName || '',
        clientHourlyRate,
        totalContractedHours,
        expectedTotalRevenue,
        consumedHours: 0,
        remainingHours: totalContractedHours,
        startDate: startDate ? new Date(startDate) : new Date(),
        endDate: endDate ? new Date(endDate) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        status: 'active',
        notes,
      },
    });

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.userId,
        action: 'create',
        entityType: 'Contract',
        entityId: contract.id,
        newValue: JSON.stringify({
          companyName: contract.companyName,
          totalContractedHours: contract.totalContractedHours,
          clientHourlyRate: contract.clientHourlyRate,
        }),
      },
    });

    return NextResponse.json({
      message: 'Contract created successfully',
      contract,
    });
  } catch (error) {
    console.error('Create contract error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
