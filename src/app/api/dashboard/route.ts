import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';

// GET /api/dashboard - Get dashboard statistics
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const dateFilter: Record<string, Date> = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) dateFilter.lte = new Date(endDate);

    // Get contract statistics
    const contractStats = await db.contract.aggregate({
      _count: true,
      _sum: {
        totalContractedHours: true,
        consumedHours: true,
        expectedTotalRevenue: true,
      },
      where: {
        status: 'active',
      },
    });

    // Get contracts near completion (remaining hours < 10% of total)
    const contractsNearCompletion = await db.contract.findMany({
      where: {
        status: 'active',
        remainingHours: { lte: 100 }, // Less than 100 hours remaining
      },
      select: {
        id: true,
        companyName: true,
        remainingHours: true,
        totalContractedHours: true,
      },
    });

    // Get over-consumed contracts
    const overConsumedContracts = await db.contract.findMany({
      where: {
        status: 'over_consumed',
      },
      select: {
        id: true,
        companyName: true,
        consumedHours: true,
        totalContractedHours: true,
      },
    });

    // Get financial statistics
    const financialStats = await db.timeEntry.aggregate({
      _sum: {
        employeePayment: true,
        clientRevenueGenerated: true,
        workedMinutes: true,
      },
      where: dateFilter.gte || dateFilter.lte
        ? { actualStart: dateFilter }
        : undefined,
    });

    const totalRevenue = financialStats._sum.clientRevenueGenerated || 0;
    const totalPayroll = financialStats._sum.employeePayment || 0;
    const netProfit = totalRevenue - totalPayroll;
    const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

    // Get employee statistics
    const employeeStats = await db.user.aggregate({
      _count: true,
      where: {
        role: 'employee',
        isActive: true,
      },
    });

    // Get shift statistics
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayShifts = await db.plannedShift.count({
      where: {
        plannedStart: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    const todayTimeEntries = await db.timeEntry.count({
      where: {
        actualStart: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    // Get time entry status breakdown
    const timeEntryStatusBreakdown = await db.timeEntry.groupBy({
      by: ['status'],
      _count: true,
      where: dateFilter.gte || dateFilter.lte
        ? { actualStart: dateFilter }
        : undefined,
    });

    // Get monthly revenue data for chart
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const monthlyData = await db.timeEntry.findMany({
      where: {
        actualStart: {
          gte: sixMonthsAgo,
        },
      },
      select: {
        actualStart: true,
        clientRevenueGenerated: true,
        employeePayment: true,
      },
    });

    // Aggregate monthly data
    const monthlyAggregated: Record<string, { revenue: number; payroll: number }> = {};
    for (const entry of monthlyData) {
      const monthKey = entry.actualStart.toISOString().substring(0, 7); // YYYY-MM
      if (!monthlyAggregated[monthKey]) {
        monthlyAggregated[monthKey] = { revenue: 0, payroll: 0 };
      }
      monthlyAggregated[monthKey].revenue += entry.clientRevenueGenerated;
      monthlyAggregated[monthKey].payroll += entry.employeePayment;
    }

    const monthlyChartData = Object.entries(monthlyAggregated)
      .map(([month, data]) => ({
        month,
        revenue: data.revenue,
        payroll: data.payroll,
        profit: data.revenue - data.payroll,
      }))
      .sort((a, b) => a.month.localeCompare(b.month));

    // Get contract revenue breakdown
    const contractRevenue = await db.timeEntry.groupBy({
      by: ['contractId'],
      _sum: {
        clientRevenueGenerated: true,
        employeePayment: true,
      },
      where: dateFilter.gte || dateFilter.lte
        ? { actualStart: dateFilter }
        : undefined,
    });

    const contracts = await db.contract.findMany({
      where: {
        id: { in: contractRevenue.map(c => c.contractId) },
      },
      select: { id: true, companyName: true },
    });

    const contractMap = new Map(contracts.map(c => [c.id, c.companyName]));
    const contractChartData = contractRevenue.map(c => ({
      contractId: c.contractId,
      contractName: contractMap.get(c.contractId) || 'Unknown',
      revenue: c._sum.clientRevenueGenerated || 0,
      payroll: c._sum.employeePayment || 0,
    }));

    return NextResponse.json({
      contracts: {
        total: contractStats._count,
        contractedHours: contractStats._sum.totalContractedHours || 0,
        consumedHours: contractStats._sum.consumedHours || 0,
        expectedRevenue: contractStats._sum.expectedTotalRevenue || 0,
        nearCompletion: contractsNearCompletion,
        overConsumed: overConsumedContracts,
      },
      finance: {
        totalRevenue,
        totalPayroll,
        netProfit,
        profitMargin,
      },
      employees: {
        total: employeeStats._count,
      },
      shifts: {
        today: todayShifts,
        withTimeEntries: todayTimeEntries,
      },
      timeEntries: {
        statusBreakdown: timeEntryStatusBreakdown.map(s => ({
          status: s.status,
          count: s._count,
        })),
      },
      charts: {
        monthly: monthlyChartData,
        byContract: contractChartData,
      },
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
