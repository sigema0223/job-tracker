import Link from "next/link";
import { avatarSvg, normalizeAvatar } from "@/lib/avatar";
import { bannerSvg, RARITY, type Rarity } from "@/lib/banner";
import { titleById } from "@/lib/game";

// The SVG strings below are built only from our own palettes and escaped text (see lib/avatar, lib/banner).

export function PixelAvatar({ avatar, seed, size = 32, halo = false, className = "" }: { avatar: unknown; seed: string; size?: number; halo?: boolean; className?: string }) {
  return (
    <span
      className={`pxav ${className}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: avatarSvg(normalizeAvatar(avatar, seed), { halo }) }}
    />
  );
}

export function Banner({ titleId, graduated = false, style, width = 260 }: { titleId: string | null | undefined; graduated?: boolean; style?: string; width?: number }) {
  const t = titleById(titleId);
  const rarity: Rarity = graduated ? "graduated" : t?.rarity ?? "common";
  const text = graduated && !t ? "성불" : t?.name ?? "칭호 없음";
  return <span className="banner" style={{ width }} dangerouslySetInnerHTML={{ __html: bannerSvg(text, rarity, style) }} />;
}

export function TitleChip({ titleId }: { titleId: string | null | undefined }) {
  const t = titleById(titleId);
  if (!t) return null;
  const r = RARITY[t.rarity];
  return (
    <span className="tchip" style={{ background: r.cloth, color: r.ink, borderColor: r.trim }}>
      {t.name}
    </span>
  );
}

export function NameTag({
  id,
  name,
  avatar,
  titleId,
  graduated,
  size = 24,
  me = false,
}: {
  id: string;
  name: string;
  avatar: unknown;
  titleId?: string | null;
  graduated?: boolean;
  size?: number;
  me?: boolean;
}) {
  return (
    <Link href={`/u/${id}`} className="nametag">
      <PixelAvatar avatar={avatar} seed={id} size={size} halo={graduated} />
      <span className="nt-name">{name}</span>
      {me && <span className="dim">(나)</span>}
      <TitleChip titleId={titleId} />
    </Link>
  );
}
