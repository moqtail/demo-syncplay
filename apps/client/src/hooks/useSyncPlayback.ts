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

import { useEffect, useRef, useCallback, useState } from 'react';
import { SyncPlayService } from '../services/SyncPlayService';
import type {
  UserRole,
  SyncConfig,
  SyncUpdateMessage,
  PlaybackControlMessage,
} from '../types';

const PLAYBACK_RATE_NORMAL = 1.0; // Normal playback speed (constant)

interface UseSyncPlaybackProps {
  syncService: SyncPlayService | null;
  role: UserRole | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  syncConfig: SyncConfig;
  timeToGroup: (time: number) => number;
  timeToObject: (time: number) => number;
  onSyncRequired?: (targetTime: number, targetGroup: number) => void;
  isIndependentMode?: boolean;
}

export function useSyncPlayback({
  syncService,
  role,
  videoRef,
  syncConfig,
  timeToGroup,
  timeToObject,
  onSyncRequired,
  isIndependentMode: isDecoupledPlayback = false,
}: UseSyncPlaybackProps) {
  const lastSyncTimeRef = useRef<number>(0);
  const syncDeltaRef = useRef<number>(0);
  const [syncDelta, setSyncDelta] = useState<number>(0);
  const broadcastIntervalRef = useRef<number | null>(null);
  const syncConfigRef = useRef<SyncConfig>(syncConfig);
  const deltaLogsRef = useRef<[number, number, number][]>([]);

  // Update the config ref whenever syncConfig changes
  useEffect(() => {
    syncConfigRef.current = syncConfig;
  }, [syncConfig]);

  const handleSyncUpdate = useCallback(
    (message: SyncUpdateMessage) => {
      const video = videoRef.current;
      if (!video || isDecoupledPlayback) return;

      const leaderTime = message.timestamp;
      const currentTime = video.currentTime;
      const delta = currentTime - leaderTime; // Signed: positive if ahead, negative if behind
      const deltaMs = delta * 1000; // Convert to milliseconds
      const absDeltaMs = Math.abs(deltaMs);

      syncDeltaRef.current = delta;
      setSyncDelta(delta);
      lastSyncTimeRef.current = Date.now();

      const config = syncConfigRef.current;
      const stableZone = config.stableZoneMs;
      const forcedJumpZone = config.forcedJumpZoneMs;
      const speedVariation = config.speedVariationPercent / 100; // Convert percentage to decimal

      // Calculate adaptive playback rates
      const PLAYBACK_RATE_FAST = 1.0 + speedVariation;
      const PLAYBACK_RATE_SLOW = 1.0 - speedVariation;

      // Determine sync zone
      let syncZone: 'stable' | 'adaptive' | 'forced-jump';
      if (absDeltaMs < stableZone) {
        syncZone = 'stable';
      } else if (absDeltaMs < forcedJumpZone) {
        syncZone = 'adaptive';
      } else {
        syncZone = 'forced-jump';
      }

      const isForceSeek = syncZone === 'forced-jump';
      deltaLogsRef.current.push([Date.now(), delta, isForceSeek ? 1 : 0]);

      console.log(
        `[SyncPlayback] Follower: delta=${deltaMs.toFixed(0)}ms, zone=${syncZone}, ` +
        `stable=${stableZone}ms, jump=${forcedJumpZone}ms, speed=±${(speedVariation * 100).toFixed(0)}%`
      );

      if (onSyncRequired) {
        onSyncRequired(leaderTime, message.groupId);
      }

      if (syncZone === 'forced-jump') {
        // Forced Jump Zone: Perform a seek and reset playback rate
        console.log(
          `[SyncPlayback] FORCED JUMP: Δ ${deltaMs.toFixed(0)}ms exceeds ${forcedJumpZone}ms - seeking to ${leaderTime.toFixed(2)}s`
        );
        video.currentTime = leaderTime;
        video.playbackRate = PLAYBACK_RATE_NORMAL;
      } else if (syncZone === 'adaptive') {
        // Adaptive Zone: Adjust playback speed to sync
        if (deltaMs < 0) {
          // Behind leader: speed up
          if (video.playbackRate !== PLAYBACK_RATE_FAST) {
            console.log(`[SyncPlayback] ADAPTIVE: Behind by ${deltaMs.toFixed(0)}ms - speeding up to ${PLAYBACK_RATE_FAST.toFixed(2)}x`);
            video.playbackRate = PLAYBACK_RATE_FAST;
          }
        } else {
          // Ahead of leader: slow down
          if (video.playbackRate !== PLAYBACK_RATE_SLOW) {
            console.log(`[SyncPlayback] ADAPTIVE: Ahead by ${deltaMs.toFixed(0)}ms - slowing down to ${PLAYBACK_RATE_SLOW.toFixed(2)}x`);
            video.playbackRate = PLAYBACK_RATE_SLOW;
          }
        }
      } else {
        // Stable Zone: Normal playback speed
        if (video.playbackRate !== PLAYBACK_RATE_NORMAL) {
          console.log(`[SyncPlayback] STABLE: In sync (Δ ${deltaMs.toFixed(0)}ms < ${stableZone}ms) - restoring normal speed`);
          video.playbackRate = PLAYBACK_RATE_NORMAL;
        }
      }

      if (message.isPlaying && video.paused) {
        video.play().catch((error) => {
          console.error('[SyncPlayback] Error starting playback:', error);
        });
      } else if (!message.isPlaying && !video.paused) {
        video.pause();
        // Reset to normal speed when paused
        video.playbackRate = PLAYBACK_RATE_NORMAL;
      }
    },
    [videoRef, onSyncRequired, isDecoupledPlayback]
  );

  const handlePlaybackControl = useCallback(
    (message: PlaybackControlMessage) => {
      const video = videoRef.current;
      if (!video || isDecoupledPlayback) return;

      // console.log(`[SyncPlayback] Follower: Playback control - ${message.action}`);

      switch (message.action) {
        case 'play':
          if (video.paused) {
            video.play().catch((error) => {
              console.error('[SyncPlayback] Error starting playback:', error);
            });
          }
          break;

        case 'pause':
          if (!video.paused) {
            video.pause();
          }
          break;

        case 'seek':
          if (message.seekTarget !== undefined) {
            //     console.log(`[SyncPlayback] Follower: Seeking to ${message.seekTarget.toFixed(2)}s`);
            video.currentTime = message.seekTarget;

            if (onSyncRequired) {
              onSyncRequired(message.seekTarget, message.groupId);
            }
          }
          break;
      }
    },
    [videoRef, onSyncRequired, isDecoupledPlayback]
  );

  useEffect(() => {
    //console.log(`[SyncPlayback] Leader broadcast effect - syncService: ${!!syncService}, role: ${role}, video: ${!!videoRef.current}`);

    if (!syncService || role !== 'leader') return;

    const broadcastPosition = () => {
      const video = videoRef.current;

      if (!video || !syncService.isConnected()) {
        return;
      }

      const currentTime = video.currentTime;
      const groupId = timeToGroup(currentTime);
      const objectId = timeToObject(currentTime);
      const isPlaying = !video.paused;

      //console.log(`[SyncPlayback] Leader: Broadcasting position t=${currentTime.toFixed(2)}s, g=${groupId}, playing=${isPlaying}`);
      syncService.sendSyncUpdate(currentTime, groupId, objectId, isPlaying);
    };

    broadcastIntervalRef.current = window.setInterval(
      broadcastPosition,
      syncConfig.leaderBroadcastIntervalMs
    );

    //console.log(`[SyncPlayback] Leader started broadcasting every ${syncConfig.leaderBroadcastIntervalMs}ms`);

    return () => {
      if (broadcastIntervalRef.current !== null) {
        clearInterval(broadcastIntervalRef.current);
        broadcastIntervalRef.current = null;
        //console.log('[SyncPlayback] Leader stopped broadcasting');
      }
    };
  }, [syncService, role, videoRef, syncConfig, timeToGroup, timeToObject]);

  useEffect(() => {
    if (!syncService || role !== 'leader' || !videoRef.current) return;

    const video = videoRef.current;

    const handlePlay = () => {
      if (!syncService.isConnected()) return;
      const currentTime = video.currentTime;
      const groupId = timeToGroup(currentTime);
      const objectId = timeToObject(currentTime);

      //console.log('[SyncPlayback] Leader: PLAY');
      syncService.sendPlaybackControl('play', currentTime, groupId, objectId);
    };

    const handlePause = () => {
      if (!syncService.isConnected()) return;
      const currentTime = video.currentTime;
      const groupId = timeToGroup(currentTime);
      const objectId = timeToObject(currentTime);

      //console.log('[SyncPlayback] Leader: PAUSE');
      syncService.sendPlaybackControl('pause', currentTime, groupId, objectId);
    };

    const handleSeeking = () => {
      if (!syncService.isConnected()) return;
      const currentTime = video.currentTime;
      const groupId = timeToGroup(currentTime);
      const objectId = timeToObject(currentTime);

      //console.log(`[SyncPlayback] Leader: SEEK to ${currentTime.toFixed(2)}s`);
      syncService.sendPlaybackControl('seek', currentTime, groupId, objectId, currentTime);
    };

    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('seeking', handleSeeking);

    return () => {
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('seeking', handleSeeking);
    };
  }, [syncService, role, videoRef, timeToGroup, timeToObject]);

  useEffect(() => {
    if (!syncService || role !== 'follower') return;

    const handleMessage = (message: SyncUpdateMessage | PlaybackControlMessage) => {
      if (message.type === 'sync-update') {
        handleSyncUpdate(message);
      } else if (message.type === 'playback-control') {
        handlePlaybackControl(message);
      }
    };

    const unsubscribe = syncService.onMessage((msg) => {
      if (msg.type === 'sync-update' || msg.type === 'playback-control') {
        handleMessage(msg as SyncUpdateMessage | PlaybackControlMessage);
      }
    });

    return unsubscribe;
  }, [syncService, role, handleSyncUpdate, handlePlaybackControl]);

  const downloadDeltaLogs = useCallback(() => {
    if (deltaLogsRef.current.length === 0) {
      alert('No sync logs to download');
      return;
    }

    const csvContent = "data:text/csv;charset=utf-8,"
      + deltaLogsRef.current.map(e => e.join(",")).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `sync_deltas_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  return {
    syncDelta,
    downloadDeltaLogs,
  };
}
