import {
  Cloud,
  Globe,
  ImageIcon,
  ShoppingBag,
  Sparkles,
  Table2,
  type LucideIcon,
} from 'lucide-react';

const MAP: Record<string, LucideIcon> = {
  shopify: ShoppingBag,
  google: Table2,
  openai: Sparkles,
  photoroom: ImageIcon,
  imgbb: Cloud,
  browserless: Globe,
};

export function credentialIcon(id: string): LucideIcon {
  return MAP[id] ?? Cloud;
}
