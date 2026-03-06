import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  updateContractHours,
  reverseContractHours,
  calculateTimeEntryMetrics,
  findMatchingShift,
} from '@/services/shiftMatching';

// GET /api/time-entries/[id] - Get time entry by ID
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

    const timeEntry = await db.timeEntry.findUnique({
      where: { id },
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
    });

    if (!timeEntry) {
      return NextResponse.json({ error: 'Time entry not found' }, { status: 404 });
    }

    // Employees can only see their own time entries
    if (!isAdmin(user) && timeEntry.employeeId !== user.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ timeEntry });
  } catch (error) {
    console.error('Get time entry error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PUT /api/time-entries/[id] - Update time entry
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

    const { id } = await params;

    const oldTimeEntry = await db.timeEntry.findUnique({
      where: { id },
    });

    if (!oldTimeEntry) {
      return NextResponse.json({ error: 'Time entry not found' }, { status: 404 });
    }

    // Employees can only edit their own time entries, admins can edit all
    if (!isAdmin(user) && oldTimeEntry.employeeId !== user.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const {
      actualStart,
      actualEnd,
      breakMinutes,
      status,
      hourlyRate, // Optional: new hourly rate
    } = body;

    // If time is being updated, recalculate everything
    if (actualStart || actualEnd || breakMinutes !== undefined) {
      const startDate = actualStart ? new Date(actualStart) : oldTimeEntry.actualStart;
      const endDate = actualEnd ? new Date(actualEnd) : oldTimeEntry.actualEnd;
      const breakMin = breakMinutes !== undefined ? breakMinutes : oldTimeEntry.breakMinutes;

      const contract = await db.contract.findUnique({
        where: { id: oldTimeEntry.contractId },
      });

      if (!contract) {
        return NextResponse.json(
          { error: 'Contract not found' },
          { status: 404 }
        );
      }

      // Calculate worked minutes first
      const workedMinutes = Math.floor(
        (endDate.getTime() - startDate.getTime()) / 60000
      ) - breakMin;

      // Find new matching shift
      const matchResult = await findMatchingShift(
        oldTimeEntry.employeeId,
        oldTimeEntry.contractId,
        startDate,
        workedMinutes
      );

      // Determine hourly rate - use from shift, or new rate, or existing rate
      let employeeHourlyRate: number;
      if (matchResult.shiftId && matchResult.employeeHourlyRate) {
        employeeHourlyRate = matchResult.employeeHourlyRate;
      } else if (hourlyRate) {
        employeeHourlyRate = parseFloat(hourlyRate);
      } else {
        employeeHourlyRate = oldTimeEntry.employeeHourlyRate;
      }

      // Calculate metrics with the determined rate
      const metrics = calculateTimeEntryMetrics(
        startDate,
        endDate,
        breakMin,
        employeeHourlyRate,
        contract.clientHourlyRate
      );

      // Reverse old contract hours and add new
      await reverseContractHours(oldTimeEntry.contractId, oldTimeEntry.workedHoursDecimal);
      await updateContractHours(oldTimeEntry.contractId, metrics.workedHoursDecimal);

      const updatedTimeEntry = await db.timeEntry.update({
        where: { id },
        data: {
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
          status: status || matchResult.status,
        },
      });

      // Create audit log
      await db.auditLog.create({
        data: {
          userId: user.userId,
          action: 'update',
          entityType: 'TimeEntry',
          entityId: id,
          oldValue: JSON.stringify({
            workedHours: oldTimeEntry.workedHoursDecimal,
            hourlyRate: oldTimeEntry.employeeHourlyRate,
            status: oldTimeEntry.status,
          }),
          newValue: JSON.stringify({
            workedHours: metrics.workedHoursDecimal,
            hourlyRate: employeeHourlyRate,
            status: updatedTimeEntry.status,
          }),
        },
      });

      return NextResponse.json({
        message: 'Time entry updated successfully',
        timeEntry: updatedTimeEntry,
      });
    }

    // If only status is being updated
    if (status) {
      const updatedTimeEntry = await db.timeEntry.update({
        where: { id },
        data: { status },
      });

      // Create audit log
      await db.auditLog.create({
        data: {
          userId: user.userId,
          action: 'update',
          entityType: 'TimeEntry',
          entityId: id,
          oldValue: JSON.stringify({ status: oldTimeEntry.status }),
          newValue: JSON.stringify({ status }),
        },
      });

      return NextResponse.json({
        message: 'Time entry status updated successfully',
        timeEntry: updatedTimeEntry,
      });
    }

    return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
  } catch (error) {
    console.error('Update time entry error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/time-entries/[id] - Delete time entry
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

    // Only admins can delete time entries
    if (!isAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;

    const timeEntry = await db.timeEntry.findUnique({
      where: { id },
    });

    if (!timeEntry) {
      return NextResponse.json({ error: 'Time entry not found' }, { status: 404 });
    }

    // Reverse contract hours
    await reverseContractHours(timeEntry.contractId, timeEntry.workedHoursDecimal);

    // Delete time entry
    await db.timeEntry.delete({
      where: { id },
    });

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.userId,
        action: 'delete',
        entityType: 'TimeEntry',
        entityId: id,
        oldValue: JSON.stringify({
          workedHours: timeEntry.workedHoursDecimal,
          contractId: timeEntry.contractId,
        }),
      },
    });

    return NextResponse.json({ message: 'Time entry deleted successfully' });
  } catch (error) {
    console.error('Delete time entry error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
