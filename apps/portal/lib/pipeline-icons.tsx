import {
  Globe,
  Layers,
  ScanEye,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

const MAP: Record<string, LucideIcon> = {
  layers: Layers,
  globe: Globe,
  scan: ScanEye,
  sparkles: Sparkles,
  shield: ShieldCheck,
  bag: ShoppingBag,
};

export function pipelineIcon(name: string): LucideIcon {
  return MAP[name] ?? Layers;
}
