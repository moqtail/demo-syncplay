/**
 * Copyright 2025 The MOQtail Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { useState, useEffect, useRef } from 'react';
import type { UserRole, SyncConfig } from '../types';

interface SyncStatusIndicatorProps {
  role: UserRole;
  roomId: string;
  leaderName: string | null;
  totalUsers: number;
  syncDelta?: number; // For followers - difference from leader in seconds
  isConnected: boolean;
  syncConfig?: SyncConfig; // For followers - sync configuration
  onSyncConfigChange?: (newConfig: Partial<SyncConfig>) => void;
  minStableZoneMs?: number;
  maxStableZoneMs?: number;
  minForcedJumpZoneMs?: number;
  maxForcedJumpZoneMs?: number;
  minSpeedVariationPercent?: number;
  maxSpeedVariationPercent?: number;
  playbackSpeed?: number; // Current playback speed
}

export function SyncStatusIndicator({
  role,
  roomId,
  leaderName,
  totalUsers,
  syncDelta,
  isConnected,
  syncConfig,
  onSyncConfigChange,
  minStableZoneMs = 100,
  maxStableZoneMs = 500,
  minForcedJumpZoneMs = 500,
  maxForcedJumpZoneMs = 2000,
  minSpeedVariationPercent = 5,
  maxSpeedVariationPercent = 50,
  playbackSpeed: playbackRate = 1.0,
}: SyncStatusIndicatorProps) {
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  const stableZone = syncConfig?.stableZoneMs ?? 200;
  const forcedJumpZone = syncConfig?.forcedJumpZoneMs ?? 1000;
  const speedVariation = syncConfig?.speedVariationPercent ?? 10;

  // Close settings when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };

    if (showSettings) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showSettings]);

  const getSyncStatusText = () => {
    if (!isConnected) return '🔴 Disconnected';

    if (role === 'leader') {
      return '✓ Broadcasting';
    } else {
      if (syncDelta === undefined) return '⏳ Waiting for sync...';
      const deltaMs = Math.abs(syncDelta * 1000);
      if (deltaMs < stableZone) return '✓ In Sync';
      if (deltaMs < forcedJumpZone) return '⚡ Adapting';
      return '❌ Out of Sync';
    }
  };

  const getSyncStatusColor = () => {
    if (!isConnected) return '#dc3545';

    if (role === 'leader') {
      return '#577B9F';
    } else {
      if (syncDelta === undefined) return '#6c757d';
      const deltaMs = Math.abs(syncDelta * 1000);
      if (deltaMs < stableZone) return '#28a745';
      if (deltaMs < forcedJumpZone) return '#ffc107';
      return '#dc3545';
    }
  };

  const handleAdjustStableZone = (increment: number) => {
    if (!onSyncConfigChange) return;
    const newValue = Math.max(minStableZoneMs, Math.min(maxStableZoneMs, stableZone + increment));
    onSyncConfigChange({ stableZoneMs: newValue });
  };

  const handleAdjustForcedJumpZone = (increment: number) => {
    if (!onSyncConfigChange) return;
    const newValue = Math.max(minForcedJumpZoneMs, Math.min(maxForcedJumpZoneMs, forcedJumpZone + increment));
    onSyncConfigChange({ forcedJumpZoneMs: newValue });
  };

  const handleAdjustSpeedVariation = (increment: number) => {
    if (!onSyncConfigChange) return;
    const newValue = Math.max(minSpeedVariationPercent, Math.min(maxSpeedVariationPercent, speedVariation + increment));
    onSyncConfigChange({ speedVariationPercent: newValue });
  };

  return (
    <div
      style={{
        padding: '16px',
        backgroundColor: '#ffffff',
        borderRadius: '8px',
        border: '2px solid #dee2e6',
        marginBottom: '16px',
      }}
    >
      <div style={{ marginBottom: '12px' }}>
        <h3 style={{ margin: 0, marginBottom: '8px', fontSize: '18px', color: '#212529' }}>
          🍿 Room: {roomId}
        </h3>
        <div style={{ display: 'flex', gap: '16px', fontSize: '14px', color: '#495057' }}>
          <span>👤 {totalUsers === 1 ? 'User' : 'Users'}: {totalUsers}</span>
          {role === 'leader' ? (
            <span style={{ fontWeight: 'bold', color: '#577B9F' }}>👑 You are the Leader</span>
          ) : (
            <span>
              👑 Leader: {leaderName || 'None'}
            </span>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '10px 12px',
          backgroundColor: '#f8f9fa',
          borderRadius: '6px',
          borderLeft: `4px solid ${getSyncStatusColor()}`,
          position: 'relative',
        }}
      >
        <span style={{ fontWeight: '600', color: '#212529' }}>Sync Status:</span>
        <span style={{ color: getSyncStatusColor(), fontWeight: '600' }}>
          {getSyncStatusText()}
        </span>
        {role === 'follower' && syncDelta !== undefined && (
          <>
            <span style={{ fontSize: '12px', color: '#6c757d', marginLeft: '8px' }}>
              {syncDelta > 0 ? '+' : ''}{(syncDelta * 1000).toFixed(0)}ms
            </span>
            {playbackRate !== 1.0 && (
              <span
                style={{
                  fontSize: '12px',
                  color: playbackRate > 1.0 ? '#dc3545' : '#17a2b8',
                  marginLeft: '8px',
                  fontWeight: '600',
                  backgroundColor: playbackRate > 1.0 ? '#ffe6e6' : '#e6f7ff',
                  padding: '2px 6px',
                  borderRadius: '3px',
                }}
                title={playbackRate > 1.0 ? 'Speeding up to catch leader' : 'Slowing down'}
              >
                {playbackRate > 1.0 ? 'playback speed' : 'playback speed'} {playbackRate.toFixed(2)}x
              </span>
            )}
          </>
        )}
        {role === 'follower' && (
          <div ref={settingsRef} style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
            <button
              onClick={() => setShowSettings(!showSettings)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: '16px',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                color: '#495057',
              }}
              title="Adjust sync settings"
            >
              ⚙️
            </button>
            {showSettings && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  right: '0',
                  marginTop: '6px',
                  padding: '16px',
                  backgroundColor: 'white',
                  borderRadius: '8px',
                  border: '1px solid #dee2e6',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.1)',
                  zIndex: 1000,
                  minWidth: '280px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px'
                }}
              >
                {/* Stable Zone */}
                <div>
                  <div style={{ marginBottom: '8px', fontSize: '11px', fontWeight: '600', color: '#495057', textAlign: 'center' }}>
                    Stable Zone (In-Sync)
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={() => handleAdjustStableZone(-10)}
                      disabled={stableZone <= minStableZoneMs}
                      style={{
                        padding: '4px 10px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        backgroundColor: stableZone <= minStableZoneMs ? '#e9ecef' : '#28a745',
                        color: stableZone <= minStableZoneMs ? '#6c757d' : 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: stableZone <= minStableZoneMs ? 'not-allowed' : 'pointer',
                      }}
                    >
                      −
                    </button>
                    <span style={{ fontSize: '13px', fontWeight: '600', minWidth: '65px', textAlign: 'center', color: '#495057' }}>
                      {stableZone}ms
                    </span>
                    <button
                      onClick={() => handleAdjustStableZone(10)}
                      disabled={stableZone >= maxStableZoneMs}
                      style={{
                        padding: '4px 10px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        backgroundColor: stableZone >= maxStableZoneMs ? '#e9ecef' : '#28a745',
                        color: stableZone >= maxStableZoneMs ? '#6c757d' : 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: stableZone >= maxStableZoneMs ? 'not-allowed' : 'pointer',
                      }}
                    >
                      +
                    </button>
                  </div>
                  <div style={{ marginTop: '4px', fontSize: '9px', color: '#6c757d', textAlign: 'center' }}>
                    {minStableZoneMs}-{maxStableZoneMs}ms
                  </div>
                </div>

                {/* Forced Jump Zone */}
                <div>
                  <div style={{ marginBottom: '8px', fontSize: '11px', fontWeight: '600', color: '#495057', textAlign: 'center' }}>
                    Forced Jump Zone
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={() => handleAdjustForcedJumpZone(-50)}
                      disabled={forcedJumpZone <= minForcedJumpZoneMs}
                      style={{
                        padding: '4px 10px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        backgroundColor: forcedJumpZone <= minForcedJumpZoneMs ? '#e9ecef' : '#dc3545',
                        color: forcedJumpZone <= minForcedJumpZoneMs ? '#6c757d' : 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: forcedJumpZone <= minForcedJumpZoneMs ? 'not-allowed' : 'pointer',
                      }}
                    >
                      −
                    </button>
                    <span style={{ fontSize: '13px', fontWeight: '600', minWidth: '65px', textAlign: 'center', color: '#495057' }}>
                      {forcedJumpZone}ms
                    </span>
                    <button
                      onClick={() => handleAdjustForcedJumpZone(50)}
                      disabled={forcedJumpZone >= maxForcedJumpZoneMs}
                      style={{
                        padding: '4px 10px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        backgroundColor: forcedJumpZone >= maxForcedJumpZoneMs ? '#e9ecef' : '#dc3545',
                        color: forcedJumpZone >= maxForcedJumpZoneMs ? '#6c757d' : 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: forcedJumpZone >= maxForcedJumpZoneMs ? 'not-allowed' : 'pointer',
                      }}
                    >
                      +
                    </button>
                  </div>
                  <div style={{ marginTop: '4px', fontSize: '9px', color: '#6c757d', textAlign: 'center' }}>
                    {minForcedJumpZoneMs}-{maxForcedJumpZoneMs}ms
                  </div>
                </div>

                {/* Speed Variation */}
                <div>
                  <div style={{ marginBottom: '8px', fontSize: '11px', fontWeight: '600', color: '#495057', textAlign: 'center' }}>
                    Speed Variation
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={() => handleAdjustSpeedVariation(-1)}
                      disabled={speedVariation <= minSpeedVariationPercent}
                      style={{
                        padding: '4px 10px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        backgroundColor: speedVariation <= minSpeedVariationPercent ? '#e9ecef' : '#ffc107',
                        color: speedVariation <= minSpeedVariationPercent ? '#6c757d' : 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: speedVariation <= minSpeedVariationPercent ? 'not-allowed' : 'pointer',
                      }}
                    >
                      −
                    </button>
                    <span style={{ fontSize: '13px', fontWeight: '600', minWidth: '65px', textAlign: 'center', color: '#495057' }}>
                      ±{speedVariation}%
                    </span>
                    <button
                      onClick={() => handleAdjustSpeedVariation(1)}
                      disabled={speedVariation >= maxSpeedVariationPercent}
                      style={{
                        padding: '4px 10px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        backgroundColor: speedVariation >= maxSpeedVariationPercent ? '#e9ecef' : '#ffc107',
                        color: speedVariation >= maxSpeedVariationPercent ? '#6c757d' : 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: speedVariation >= maxSpeedVariationPercent ? 'not-allowed' : 'pointer',
                      }}
                    >
                      +
                    </button>
                  </div>
                  <div style={{ marginTop: '4px', fontSize: '9px', color: '#6c757d', textAlign: 'center' }}>
                    {minSpeedVariationPercent}-{maxSpeedVariationPercent}%
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
