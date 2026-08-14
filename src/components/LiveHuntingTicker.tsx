'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Radio, ShieldAlert, Sparkles, CheckCircle, Info, AlertTriangle } from 'lucide-react';

interface TelemetryLog {
  id: string;
  timestamp: string;
  worker: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR' | 'ALERT';
}

export function LiveHuntingTicker() {
  const [logs, setLogs] = useState<TelemetryLog[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Initial fetch of recent logs
    fetch('/api/events')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.logs)) {
          setLogs(data.logs);
        }
      })
      .catch(console.error);

    // Setup SSE connection
    const eventSource = new EventSource('/api/events');

    eventSource.onopen = () => {
      setIsConnected(true);
    };

    eventSource.onmessage = (event) => {
      try {
        const log: TelemetryLog = JSON.parse(event.data);
        setLogs((prev) => [log, ...prev.slice(0, 49)]);
      } catch (err) {
        console.error('Error parsing SSE event:', err);
      }
    };

    eventSource.onerror = () => {
      setIsConnected(false);
    };

    return () => {
      eventSource.close();
    };
  }, []);

  return (
    <div className="rounded-xl bg-[#0b101d] border border-slate-800/80 p-4 flex flex-col h-[340px] shadow-inner">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 mb-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-bold font-mono uppercase tracking-wider text-slate-200">
            24/7 Autonomous Hunting Telemetry Feed
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
              isConnected
                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/50'
                : 'bg-amber-950/60 text-amber-300 border-amber-800/50'
            }`}
          >
            {isConnected ? 'LIVE SSE STREAM' : 'POLLING'}
          </span>
        </div>
      </div>

      {/* Log Feed List */}
      <div ref={containerRef} className="flex-1 overflow-y-auto space-y-2 pr-1 font-mono text-xs">
        {logs.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-xs">
            Waiting for next telemetry event...
          </div>
        ) : (
          logs.map((log) => {
            let badgeColor = 'text-slate-400 bg-slate-900 border-slate-800';
            let Icon = Info;

            if (log.type === 'SUCCESS') {
              badgeColor = 'text-emerald-400 bg-emerald-950/50 border-emerald-800/60';
              Icon = CheckCircle;
            } else if (log.type === 'ALERT') {
              badgeColor = 'text-rose-400 bg-rose-950/60 border-rose-800/80';
              Icon = ShieldAlert;
            } else if (log.type === 'WARN') {
              badgeColor = 'text-amber-400 bg-amber-950/50 border-amber-800/60';
              Icon = AlertTriangle;
            }

            const timeFormatted = new Date(log.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            });

            return (
              <div
                key={log.id}
                className="p-2 rounded-lg bg-slate-950/50 border border-slate-800/50 flex items-start gap-2.5 hover:bg-slate-900/60 transition"
              >
                <div className="text-[10px] text-slate-500 shrink-0 pt-0.5">
                  {timeFormatted}
                </div>

                <div className={`px-1.5 py-0.2 rounded text-[10px] font-bold border shrink-0 ${badgeColor}`}>
                  {log.worker}
                </div>

                <div className="text-slate-300 text-[11px] leading-relaxed break-words flex-1">
                  {log.message}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
