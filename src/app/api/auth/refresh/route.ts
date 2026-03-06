import { NextRequest, NextResponse } from 'next/server';
import {
  verifyRefreshToken,
  validateRefreshToken,
  generateAuthTokens,
  deleteRefreshToken,
} from '@/lib/auth';
import { db } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { refreshToken } = body;

    if (!refreshToken) {
      return NextResponse.json(
        { error: 'Refresh token is required' },
        { status: 400 }
      );
    }

    // Verify token structure
    if (!verifyRefreshToken(refreshToken)) {
      return NextResponse.json(
        { error: 'Invalid refresh token' },
        { status: 401 }
      );
    }

    // Validate token in database
    const userId = await validateRefreshToken(refreshToken);

    if (!userId) {
      return NextResponse.json(
        { error: 'Refresh token expired or not found' },
        { status: 401 }
      );
    }

    // Get user
    const user = await db.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: 'User not found or inactive' },
        { status: 401 }
      );
    }

    // Delete old refresh token
    await deleteRefreshToken(refreshToken);

    // Generate new tokens
    const tokens = await generateAuthTokens(user.id, user.username, user.role);

    return NextResponse.json({
      message: 'Token refreshed successfully',
      ...tokens,
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
