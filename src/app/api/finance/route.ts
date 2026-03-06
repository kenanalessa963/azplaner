import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';

// GET /api/finance - Get financial reports
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const reportType = searchParams.get('type') || 'payroll';
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const employeeId = searchParams.get('employeeId');
    const contractId = searchParams.get('contractId');

    const dateFilter: Record<string, Date> = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) dateFilter.lte = new Date(endDate);

    if (reportType === 'payroll') {
      // Employee payroll report
      const whereClause: Record<string, unknown> = {};
      if (employeeId) whereClause.employeeId = employeeId;
      if (startDate || endDate) whereClause.actualStart = dateFilter;

      if (employeeId) {
        // Single employee report
        const entries = await db.timeEntry.findMany({
          where: whereClause,
          include: {
            contract: {
              select: { companyName: true },
            },
          },
          orderBy: { actualStart: 'desc' },
        });

        const totalHours = entries.reduce((sum, e) => sum + e.workedHoursDecimal, 0);
        const totalPayment = entries.reduce((sum, e) => sum + e.employeePayment, 0);

        const employee = await db.user.findUnique({
          where: { id: employeeId },
          select: { fullName: true },
        });

        return NextResponse.json({
          type: 'payroll',
          employee,
          entries,
          summary: {
            totalEntries: entries.length,
            totalHours,
            totalPayment,
          },
        });
      } else {
        // All employees report
        const employeePayrolls = await db.timeEntry.groupBy({
          by: ['employeeId'],
          _sum: {
            workedHoursDecimal: true,
            employeePayment: true,
          },
          _count: true,
          where: whereClause,
        });

        const employees = await db.user.findMany({
          where: {
            id: { in: employeePayrolls.map(e => e.employeeId) },
          },
          select: { id: true, fullName: true },
        });

        const employeeMap = new Map(employees.map(e => [e.id, e]));
        const payrollData = employeePayrolls.map(p => ({
          employee: employeeMap.get(p.employeeId),
          totalHours: p._sum.workedHoursDecimal || 0,
          totalPayment: p._sum.employeePayment || 0,
          entryCount: p._count,
        }));

        const totals = {
          totalHours: payrollData.reduce((sum, p) => sum + p.totalHours, 0),
          totalPayment: payrollData.reduce((sum, p) => sum + p.totalPayment, 0),
          totalEntries: payrollData.reduce((sum, p) => sum + p.entryCount, 0),
        };

        return NextResponse.json({
          type: 'payroll',
          employees: payrollData,
          totals,
        });
      }
    } else if (reportType === 'contracts') {
      // Contract profitability report
      const whereClause: Record<string, unknown> = {};
      if (contractId) whereClause.contractId = contractId;
      if (startDate || endDate) whereClause.actualStart = dateFilter;

      if (contractId) {
        // Single contract report
        const entries = await db.timeEntry.findMany({
          where: whereClause,
          include: {
            employee: {
              select: { fullName: true },
            },
          },
          orderBy: { actualStart: 'desc' },
        });

        const contract = await db.contract.findUnique({
          where: { id: contractId },
        });

        const totalRevenue = entries.reduce((sum, e) => sum + e.clientRevenueGenerated, 0);
        const totalPayroll = entries.reduce((sum, e) => sum + e.employeePayment, 0);
        const totalHours = entries.reduce((sum, e) => sum + e.workedHoursDecimal, 0);

        return NextResponse.json({
          type: 'contracts',
          contract,
          entries,
          summary: {
            totalEntries: entries.length,
            totalHours,
            totalRevenue,
            totalPayroll,
            netProfit: totalRevenue - totalPayroll,
            profitMargin: totalRevenue > 0 ? ((totalRevenue - totalPayroll) / totalRevenue) * 100 : 0,
          },
        });
      } else {
        // All contracts report
        const contractProfits = await db.timeEntry.groupBy({
          by: ['contractId'],
          _sum: {
            workedHoursDecimal: true,
            clientRevenueGenerated: true,
            employeePayment: true,
          },
          _count: true,
          where: whereClause,
        });

        const contracts = await db.contract.findMany({
          where: {
            id: { in: contractProfits.map(c => c.contractId) },
          },
          select: {
            id: true,
            companyName: true,
            clientHourlyRate: true,
            totalContractedHours: true,
            consumedHours: true,
            status: true,
          },
        });

        const contractMap = new Map(contracts.map(c => [c.id, c]));
        const contractData = contractProfits.map(p => {
          const contract = contractMap.get(p.contractId);
          const revenue = p._sum.clientRevenueGenerated || 0;
          const payroll = p._sum.employeePayment || 0;
          return {
            contract,
            totalHours: p._sum.workedHoursDecimal || 0,
            totalRevenue: revenue,
            totalPayroll: payroll,
            netProfit: revenue - payroll,
            profitMargin: revenue > 0 ? ((revenue - payroll) / revenue) * 100 : 0,
            entryCount: p._count,
          };
        });

        const totals = {
          totalHours: contractData.reduce((sum, c) => sum + c.totalHours, 0),
          totalRevenue: contractData.reduce((sum, c) => sum + c.totalRevenue, 0),
          totalPayroll: contractData.reduce((sum, c) => sum + c.totalPayroll, 0),
          netProfit: contractData.reduce((sum, c) => sum + c.netProfit, 0),
          totalEntries: contractData.reduce((sum, c) => sum + c.entryCount, 0),
        };

        return NextResponse.json({
          type: 'contracts',
          contracts: contractData,
          totals,
        });
      }
    } else if (reportType === 'profit') {
      // Profit margin report
      const whereClause: Record<string, unknown> = {};
      if (startDate || endDate) whereClause.actualStart = dateFilter;

      const entries = await db.timeEntry.findMany({
        where: whereClause,
        include: {
          employee: { select: { fullName: true } },
          contract: { select: { companyName: true, clientHourlyRate: true } },
        },
        orderBy: { actualStart: 'desc' },
      });

      // Group by day
      const dailyData: Record<string, { revenue: number; payroll: number; hours: number }> = {};
      for (const entry of entries) {
        const dayKey = entry.actualStart.toISOString().split('T')[0];
        if (!dailyData[dayKey]) {
          dailyData[dayKey] = { revenue: 0, payroll: 0, hours: 0 };
        }
        dailyData[dayKey].revenue += entry.clientRevenueGenerated;
        dailyData[dayKey].payroll += entry.employeePayment;
        dailyData[dayKey].hours += entry.workedHoursDecimal;
      }

      const dailyReport = Object.entries(dailyData).map(([date, data]) => ({
        date,
        revenue: data.revenue,
        payroll: data.payroll,
        profit: data.revenue - data.payroll,
        hours: data.hours,
        margin: data.revenue > 0 ? ((data.revenue - data.payroll) / data.revenue) * 100 : 0,
      }));

      const totalRevenue = entries.reduce((sum, e) => sum + e.clientRevenueGenerated, 0);
      const totalPayroll = entries.reduce((sum, e) => sum + e.employeePayment, 0);

      return NextResponse.json({
        type: 'profit',
        daily: dailyReport,
        entries,
        summary: {
          totalRevenue,
          totalPayroll,
          netProfit: totalRevenue - totalPayroll,
          profitMargin: totalRevenue > 0 ? ((totalRevenue - totalPayroll) / totalRevenue) * 100 : 0,
        },
      });
    }

    return NextResponse.json({ error: 'Invalid report type' }, { status: 400 });
  } catch (error) {
    console.error('Get finance report error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
