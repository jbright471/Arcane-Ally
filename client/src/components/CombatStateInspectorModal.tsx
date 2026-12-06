import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Badge } from './ui/badge';
import { ScrollArea } from './ui/scroll-area';
import { Shield, Activity, User, Eye } from 'lucide-react';

interface StatSource {
  source: string;
  value: number;
  type?: string;
}

interface InspectorData {
  characterId: string;
  name: string;
  ac: {
    finalAC: number;
    breakdown: StatSource[];
  };
  abilityScores: Record<string, { final: number; modifier: number; breakdown: StatSource[] }>;
  activeConditions: string[];
  activeBuffs: unknown[];
}

function StatSources({ sources }: { sources: StatSource[] }) {
  return sources.map((entry, index) => (
    <div key={`${entry.source}-${index}`} className="flex justify-between gap-3">
      <span className="text-muted-foreground">
        {entry.source}
        {(entry.type?.includes('override') || entry.type === 'setAC') && <span> (override)</span>}
      </span>
      <span>{entry.value}</span>
    </div>
  ));
}

interface CombatStateInspectorModalProps {
  characterId: string;
  characterName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CombatStateInspectorModal({ characterId, characterName, open, onOpenChange }: CombatStateInspectorModalProps) {
  const [data, setData] = useState<InspectorData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !characterId) return;

    let current = true;
    setLoading(true);
    setError(null);
    fetch(`/api/characters/${characterId}/combat-inspector`)
      .then(res => {
        if (!res.ok) throw new Error('Failed to fetch inspector data');
        return res.json();
      })
      .then(data => {
        if (current) setData(data);
      })
      .catch(err => {
        if (current) setError(err.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });

    return () => { current = false; };
  }, [open, characterId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] bg-background/95 backdrop-blur border-primary/20">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl">
            <Eye className="h-5 w-5 text-primary" />
            Combat State Inspector: {characterName}
          </DialogTitle>
          <DialogDescription>
            Values are loaded when you open the Inspector. Close and reopen it to refresh.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-8 text-center text-muted-foreground animate-pulse">Scanning state matrix...</div>
        ) : error ? (
          <div className="py-8 text-center text-destructive">{error}</div>
        ) : data ? (
          <ScrollArea className="max-h-[60vh] pr-4">
            <div className="space-y-6 pb-4">
              
              {/* AC Breakdown */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold border-b border-border pb-1">
                  <Shield className="h-4 w-4 text-mana" /> Armor Class Resolution
                </h3>
                <div className="bg-secondary/30 rounded-lg p-3 space-y-1 text-sm font-mono">
                  <StatSources sources={data.ac.breakdown} />
                  <div className="pt-2 mt-2 border-t border-border flex justify-between font-bold text-base">
                    <span>Final AC:</span>
                    <span className="text-mana">{data.ac.finalAC}</span>
                  </div>
                </div>
              </div>

              {/* Ability Scores */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold border-b border-border pb-1">
                  <User className="h-4 w-4 text-primary" /> Ability Scores
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Object.entries(data.abilityScores).map(([stat, details]) => (
                    <div key={stat} className="bg-secondary/30 rounded-lg p-2 text-xs font-mono">
                      <div className="font-bold text-center mb-1 text-foreground">{stat.toUpperCase()}</div>
                      <StatSources sources={details.breakdown} />
                      <div className="border-t border-border mt-1 pt-1 flex justify-between font-bold">
                        <span>Total:</span>
                        <span>{details.final} <span className="text-primary text-[10px]">({details.modifier > 0 ? '+' : ''}{details.modifier})</span></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Conditions */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold border-b border-border pb-1">
                  <Activity className="h-4 w-4 text-destructive" /> Active Conditions
                </h3>
                {data.activeConditions.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {data.activeConditions.map((cond, idx) => (
                      <Badge key={idx} variant="destructive">{cond}</Badge>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground italic">None</div>
                )}
              </div>

            </div>
          </ScrollArea>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
