import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';

// GET /api/contracts/[id] - Get contract by ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const contract = await db.contract.findUnique({
      where: { id },
      include: {
        plannedShifts: {
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                username: true,
              },
            },
          },
          orderBy: { plannedStart: 'desc' },
          take: 10,
        },
        timeEntries: {
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                username: true,
              },
            },
          },
          orderBy: { actualStart: 'desc' },
          take: 10,
        },
        _count: {
          select: {
            plannedShifts: true,
            timeEntries: true,
          },
        },
      },
    });

    if (!contract) {
      return NextResponse.json({ error: 'Contract not found' }, { status: 404 });
    }

    // Calculate metrics
    const revenueResult = await db.timeEntry.aggregate({
      where: { contractId: id },
      _sum: { clientRevenueGenerated: true },
    });

    const payrollResult = await db.timeEntry.aggregate({
      where: { contractId: id },
      _sum: { employeePayment: true },
    });

    const totalRevenueGenerated = revenueResult._sum.clientRevenueGenerated || 0;
    const totalPayrollCost = payrollResult._sum.employeePayment || 0;

    return NextResponse.json({
      contract: {
        ...contract,
        totalRevenueGenerated,
        totalPayrollCost,
        netProfit: totalRevenueGenerated - totalPayrollCost,
        profitMargin: totalRevenueGenerated > 0
          ? ((totalRevenueGenerated - totalPayrollCost) / totalRevenueGenerated) * 100
          : 0,
      },
    });
  } catch (error) {
    console.error('Get contract error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PUT /api/contracts/[id] - Update contract (admin only)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const {
      companyName,
      locationName,
      clientHourlyRate,
      totalContractedHours,
      startDate,
      endDate,
      notes,
      status,
    } = body;

    const oldContract = await db.contract.findUnique({
      where: { id },
    });

    if (!oldContract) {
      return NextResponse.json({ error: 'Contract not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};

    if (companyName) updateData.companyName = companyName;
    if (locationName !== undefined) updateData.locationName = locationName;
    if (clientHourlyRate !== undefined) updateData.clientHourlyRate = clientHourlyRate;
    if (totalContractedHours !== undefined) {
      updateData.totalContractedHours = totalContractedHours;
      updateData.expectedTotalRevenue = (clientHourlyRate || oldContract.clientHourlyRate) * totalContractedHours;
      updateData.remainingHours = totalContractedHours - oldContract.consumedHours;
    }
    if (startDate) updateData.startDate = new Date(startDate);
    if (endDate) updateData.endDate = new Date(endDate);
    if (notes !== undefined) updateData.notes = notes;
    if (status) updateData.status = status;

    const updatedContract = await db.contract.update({
      where: { id },
      data: updateData,
    });

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.userId,
        action: 'update',
        entityType: 'Contract',
        entityId: id,
        oldValue: JSON.stringify({
          companyName: oldContract.companyName,
          clientHourlyRate: oldContract.clientHourlyRate,
          totalContractedHours: oldContract.totalContractedHours,
          status: oldContract.status,
        }),
        newValue: JSON.stringify({
          companyName: updatedContract.companyName,
          clientHourlyRate: updatedContract.clientHourlyRate,
          totalContractedHours: updatedContract.totalContractedHours,
          status: updatedContract.status,
        }),
      },
    });

    return NextResponse.json({
      message: 'Contract updated successfully',
      contract: updatedContract,
    });
  } catch (error) {
    console.error('Update contract error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/contracts/[id] - Delete contract (admin only)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;

    const contract = await db.contract.findUnique({
      where: { id },
    });

    if (!contract) {
      return NextResponse.json({ error: 'Contract not found' }, { status: 404 });
    }

    await db.contract.delete({
      where: { id },
    });

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.userId,
        action: 'delete',
        entityType: 'Contract',
        entityId: id,
        oldValue: JSON.stringify({
          companyName: contract.companyName,
          totalContractedHours: contract.totalContractedHours,
        }),
      },
    });

    return NextResponse.json({ message: 'Contract deleted successfully' });
  } catch (error) {
    console.error('Delete contract error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
