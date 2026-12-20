import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Anchor, Compass, Crosshair, Hammer, Lock, Minus, Plus, Shield } from 'lucide-react';
import { t } from '../data/i18n';
import mapGeometries from '../data/mapGeometries.json';
import {
  getAttackEligibility,
  isCoastalTerritory,
  isTerritoryUnlocked,
  lonLatToSvg,
  MAP_HEIGHT,
  MAP_WIDTH,
  TERRITORIES,
  TERRITORY_META_MAP,
} from '../data/territories';
import type { Faction, Lang, StrikeEffect, TerritoryMeta, TerritoryState } from '../types/game';

interface CameraState {
  x: number;
  y: number;
  scale: number;
}

export type CameraPreset = 'all' | 'strait' | 'taiwan' | 'mainland';

const CAMERA_PRESETS: Record<CameraPreset, CameraState> = {
  all: { x: 265, y: 185, scale: 0.62 },
  strait: { x: -1245, y: -1260, scale: 2.8 },
  taiwan: { x: -3376, y: -3179, scale: 5.6 },
  mainland: { x: -420, y: -440, scale: 1.65 },
};

const MAJOR_INLAND_LABEL_IDS = new Set([
  'cn_xinjiang',
  'cn_xizang',
  'cn_sichuan',
  'cn_neimenggu',
  'cn_heilongjiang',
  'cn_henan',
  'cn_shaanxi',
  'cn_guangxi',
  'cn_yunnan',
  'cn_liaoning',
  'cn_gansu',
  'cn_qinghai',
]);

const COMPACT_ISLAND_IDS = new Set([
  'tw_kinmen',
  'tw_matsu',
  'tw_penghu',
  'cn_hongkong',
  'cn_macau',
  'tw_keelung',
  'tw_chiayi_city',
  'tw_hsinchu_city',
]);

const REGION_GEOMS = mapGeometries.regions as Record<
  string,
  { d: string; cx: number; cy: number }
>;

interface RegionGeom {
  d: string;
  cx: number;
  cy: number;
}

const RegionShape = React.memo(function RegionShape({
  meta,
  geom,
  state,
  unlocked,
  outOfRange,
  selected,
  hovered,
  scale,
  draggingRef,
  onHover,
  onLeave,
  onSelect,
}: {
  meta: TerritoryMeta;
  geom: RegionGeom;
  state: TerritoryState | undefined;
  unlocked: boolean;
  outOfRange: boolean;
  selected: boolean;
  hovered: boolean;
  scale: number;
  draggingRef: React.MutableRefObject<{ dragging: boolean; moved: boolean }>;
  onHover: (id: string) => void;
  onLeave: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const faction = state ? state.faction : meta.originalFaction;
  const hpRatio = state ? Math.max(0.2, state.controlHp / Math.max(1, state.maxHp)) : 1;
  const isDamaged = unlocked && !!(state && state.controlHp < state.maxHp);
  const isCompactIsland = COMPACT_ISLAND_IDS.has(meta.id);

  const fillId = !unlocked
    ? 'url(#bgLandTerrain)'
    : faction === 'TW'
      ? selected
        ? 'url(#twFillSelected)'
        : hovered
          ? 'url(#twFillHover)'
          : 'url(#twFillBase)'
      : selected
        ? 'url(#cnFillSelected)'
        : hovered
          ? 'url(#cnFillHover)'
          : 'url(#cnFillBase)';

  const strokeColor = !unlocked
    ? selected
      ? '#FBBF24'
      : hovered
        ? '#94A3B8'
        : '#2D425E'
    : selected
      ? '#FBBF24'
      : hovered
        ? '#F8FAFC'
        : faction === 'TW'
          ? '#93C5FD'
          : '#FCA5A5';

  const strokeOpacity = selected ? 1 : hovered ? 0.92 : unlocked ? 0.45 : 0.7;
  const strokeW = (selected ? 1.9 : hovered ? 1.25 : unlocked ? 0.6 : 0.7) / Math.pow(scale, 0.78);
  const fillOpacity = !unlocked
    ? selected
      ? 0.96
      : hovered
        ? 0.92
        : 0.85
    : selected
      ? 0.96
      : outOfRange
        ? 0.54
        : 0.68 + hpRatio * 0.27;

  return (
    <g
      onMouseEnter={() => {
        if (draggingRef.current.dragging) return;
        onHover(meta.id);
      }}
      onMouseLeave={() => {
        if (draggingRef.current.dragging) return;
        onLeave(meta.id);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!draggingRef.current.moved) {
          onSelect(meta.id);
        }
      }}
      className="cursor-pointer"
      filter={selected ? 'url(#selectedGlow)' : undefined}
    >
      <path
        d={geom.d}
        fill={fillId}
        fillOpacity={fillOpacity}
        stroke={strokeColor}
        strokeOpacity={strokeOpacity}
        strokeWidth={strokeW}
        strokeLinejoin="round"
      />
      {isDamaged && <path d={geom.d} fill="url(#siegeHatch)" pointerEvents="none" />}
      {isCompactIsland && unlocked && (
        <circle
          cx={geom.cx}
          cy={geom.cy}
          r={Math.max(2.6, 8.5 / Math.pow(scale, 0.8))}
          fill={faction === 'TW' ? '#3B82F6' : '#EF4444'}
          fillOpacity={selected ? 0.28 : hovered ? 0.24 : 0.14}
          stroke={selected ? '#FBBF24' : faction === 'TW' ? '#60A5FA' : '#F87171'}
          strokeOpacity={selected ? 0.95 : 0.6}
          strokeWidth={0.85 / Math.pow(scale, 0.75)}
          strokeDasharray={selected ? undefined : `${2.2 / Math.sqrt(scale)} ${1.8 / Math.sqrt(scale)}`}
        />
      )}
    </g>
  );
});

const RegionLabel = React.memo(function RegionLabel({
  meta,
  geom,
  state,
  unlocked,
  selected,
  hovered,
  scale,
  lang,
  nowMs,
}: {
  meta: TerritoryMeta;
  geom: RegionGeom;
  state: TerritoryState | undefined;
  unlocked: boolean;
  selected: boolean;
  hovered: boolean;
  scale: number;
  lang: Lang;
  nowMs: number;
}) {
  const faction = state ? state.faction : meta.originalFaction;
  const isBuilding = unlocked && !!(state && state.buildingType && state.buildingCompletesAt > nowMs);
  const hasGarrison = unlocked && !!(state && state.garrisonCount > 0);
  const isTw = meta.originalFaction === 'TW';
  const showLabel =
    selected ||
    hovered ||
    (!unlocked
      ? MAJOR_INLAND_LABEL_IDS.has(meta.id) || scale >= 1.45
      : isTw
        ? scale >= 3.8 ||
          meta.id === 'tw_taipei' ||
          meta.id === 'tw_taichung' ||
          meta.id === 'tw_kaohsiung' ||
          meta.id === 'tw_hualien' ||
          (scale >= 2.2 &&
            (meta.id === 'tw_kinmen' ||
              meta.id === 'tw_penghu' ||
              meta.id === 'tw_matsu' ||
              meta.id === 'tw_tainan' ||
              meta.id === 'tw_taoyuan'))
        : scale >= 1.35 || (meta.id !== 'cn_macau' && meta.id !== 'cn_tianjin'));

  if (!showLabel) return null;

  const invScale = 1 / Math.pow(scale, 0.78);
  const fontSize = Math.max(2.2, Math.min(12, (isTw ? 8.2 : !unlocked ? 8.6 : 9.6) * invScale));
  const labelText = lang === 'zh-TW' ? meta.nameTw : meta.nameCn;
  const shortLabel = scale < 2.6 && labelText.includes(' (') ? labelText.split(' (')[0] : labelText;

  return (
    <g transform={`translate(${geom.cx}, ${geom.cy})`}>
      {unlocked ? (
        meta.tier === 'capital' ? (
          <circle
            cx={0}
            cy={-fontSize * 0.95}
            r={fontSize * 0.24}
            fill="#FBBF24"
            stroke="#06101D"
            strokeWidth={fontSize * 0.08}
          />
        ) : (
          <circle
            cx={0}
            cy={-fontSize * 0.85}
            r={fontSize * 0.14}
            fill={selected ? '#FBBF24' : '#E2E8F0'}
            opacity="0.85"
          />
        )
      ) : (
        <circle
          cx={0}
          cy={-fontSize * 0.85}
          r={fontSize * 0.13}
          fill={selected ? '#FBBF24' : '#475569'}
          opacity="0.7"
        />
      )}
      <text
        y={0}
        textAnchor="middle"
        dominantBaseline="central"
        fill="none"
        stroke="#050C17"
        strokeWidth={fontSize * 0.32}
        strokeLinejoin="round"
        opacity={unlocked ? 0.88 : 0.75}
        fontSize={fontSize}
        fontWeight={selected || (unlocked && meta.tier === 'capital') ? 700 : 600}
      >
        {shortLabel}
      </text>
      <text
        y={0}
        textAnchor="middle"
        dominantBaseline="central"
        fill={selected ? '#FDE68A' : !unlocked ? (hovered ? '#CBD5E1' : '#64748B') : '#F8FAFC'}
        fontSize={fontSize}
        fontWeight={selected || (unlocked && meta.tier === 'capital') ? 700 : 600}
      >
        {shortLabel}
      </text>
      {unlocked && (scale >= 2.2 || (state && state.controlHp < state.maxHp) || selected) && (
        <g transform={`translate(${-fontSize * 1.3}, ${fontSize * 0.68})`}>
          <rect
            width={fontSize * 2.6}
            height={fontSize * 0.24}
            rx={fontSize * 0.12}
            fill="#050C17"
            opacity="0.85"
          />
          <rect
            width={fontSize * 2.6 * (state ? state.controlHp / Math.max(1, state.maxHp) : 1)}
            height={fontSize * 0.24}
            rx={fontSize * 0.12}
            fill={faction === 'TW' ? '#60A5FA' : '#F87171'}
          />
        </g>
      )}
      {unlocked && (hasGarrison || isBuilding) && (scale >= 2.0 || selected) && (
        <circle
          cx={fontSize * 1.55}
          cy={fontSize * 0.8}
          r={fontSize * 0.22}
          fill={isBuilding ? '#F59E0B' : '#10B981'}
          stroke="#050C17"
          strokeWidth={fontSize * 0.08}
        />
      )}
    </g>
  );
});

interface StraitMapProps {
  lang: Lang;
  playerFaction: Faction;
  territories: Record<string, TerritoryState>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  focusTrigger: { id: string; nonce: number } | null;
  strikes: StrikeEffect[];
}

const StraitMapView: React.FC<StraitMapProps> = ({
  lang,
  playerFaction,
  territories,
  selectedId,
  onSelect,
  focusTrigger,
  strikes,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraGroupRef = useRef<SVGGElement | null>(null);
  const [camera, setCamera] = useState<CameraState>(CAMERA_PRESETS.strait);
  const cameraRef = useRef<CameraState>(CAMERA_PRESETS.strait);
  const animFrameRef = useRef<number | null>(null);
  const paintFrameRef = useRef<number | null>(null);
  const pendingCameraRef = useRef<CameraState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activePreset, setActivePreset] = useState<CameraPreset | null>('strait');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; scale: number; midX: number; midY: number; origX: number; origY: number } | null>(null);
  const dragRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const clampCamera = useCallback((next: CameraState): CameraState => {
    const scale = Math.min(9.5, Math.max(0.45, next.scale));
    const maxOffsetX = Math.max(680, 620 + 440 * scale);
    const minOffsetX = MAP_WIDTH - MAP_WIDTH * scale - 380;
    const maxOffsetY = Math.max(540, 480 + 340 * scale);
    const minOffsetY = MAP_HEIGHT - MAP_HEIGHT * scale - 280;
    return {
      scale,
      x: Math.min(maxOffsetX, Math.max(minOffsetX, next.x)),
      y: Math.min(maxOffsetY, Math.max(minOffsetY, next.y)),
    };
  }, []);

  const paintCamera = useCallback((next: CameraState) => {
    cameraRef.current = next;
    const node = cameraGroupRef.current;
    if (node) {
      node.setAttribute('transform', `translate(${next.x}, ${next.y}) scale(${next.scale})`);
    }
  }, []);

  const cancelAnim = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (paintFrameRef.current !== null) {
      cancelAnimationFrame(paintFrameRef.current);
      paintFrameRef.current = null;
    }
    pendingCameraRef.current = null;
  }, []);

  const scheduleCameraPaint = useCallback(
    (next: CameraState) => {
      pendingCameraRef.current = next;
      if (paintFrameRef.current !== null) return;
      paintFrameRef.current = requestAnimationFrame(() => {
        paintFrameRef.current = null;
        const pending = pendingCameraRef.current;
        pendingCameraRef.current = null;
        if (pending) paintCamera(pending);
      });
    },
    [paintCamera]
  );

  const commitCamera = useCallback(
    (next: CameraState) => {
      paintCamera(next);
      setCamera((prev) =>
        prev.x === next.x && prev.y === next.y && prev.scale === next.scale ? prev : next
      );
    },
    [paintCamera]
  );

  const setCameraImmediate = useCallback(
    (updater: CameraState | ((prev: CameraState) => CameraState)) => {
      cancelAnim();
      const prev = cameraRef.current;
      const next = clampCamera(typeof updater === 'function' ? updater(prev) : updater);
      if (next.scale !== prev.scale) {
        commitCamera(next);
      } else {
        scheduleCameraPaint(next);
      }
    },
    [cancelAnim, clampCamera, commitCamera, scheduleCameraPaint]
  );

  const animateCameraTo = useCallback(
    (targetRaw: CameraState) => {
      cancelAnim();
      const target = clampCamera(targetRaw);
      const start = cameraRef.current;
      const startTime = performance.now();
      const duration = 280;

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const cur: CameraState = {
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          scale: start.scale + (target.scale - start.scale) * eased,
        };
        commitCamera(cur);
        if (progress < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
        }
      };
      animFrameRef.current = requestAnimationFrame(step);
    },
    [cancelAnim, clampCamera, commitCamera, paintCamera]
  );

  useEffect(() => cancelAnim, [cancelAnim]);

  const applyPreset = useCallback(
    (preset: CameraPreset) => {
      setActivePreset(preset);
      animateCameraTo(CAMERA_PRESETS[preset]);
    },
    [animateCameraTo]
  );

  useEffect(() => {
    if (!focusTrigger) return;
    const geom = REGION_GEOMS[focusTrigger.id];
    const meta = TERRITORIES.find((item) => item.id === focusTrigger.id);
    if (!geom || !meta) return;
    const targetScale = COMPACT_ISLAND_IDS.has(meta.id)
      ? 6.8
      : meta.originalFaction === 'TW'
        ? 5.4
        : meta.inlandLocked
          ? 1.55
          : 2.5;
    setActivePreset(null);
    animateCameraTo({
      scale: targetScale,
      x: MAP_WIDTH / 2 - geom.cx * targetScale,
      y: MAP_HEIGHT / 2 - geom.cy * targetScale,
    });
  }, [focusTrigger, animateCameraTo]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mouseX = ((e.clientX - rect.left) / rect.width) * MAP_WIDTH;
      const mouseY = ((e.clientY - rect.top) / rect.height) * MAP_HEIGHT;
      const factor = e.deltaY < 0 ? 1.2 : 0.83;
      setActivePreset((prev) => (prev === null ? prev : null));
      setCameraImmediate((prev) => {
        const nextScale = Math.min(9.5, Math.max(0.45, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: mouseX - (mouseX - prev.x) * ratio,
          y: mouseY - (mouseY - prev.y) * ratio,
        };
      });
    },
    [setCameraImmediate]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cancelAnim();

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        pinchStartRef.current = {
          dist: Math.max(10, dist),
          scale: cameraRef.current.scale,
          midX: (((pts[0].x + pts[1].x) / 2 - rect.left) / rect.width) * MAP_WIDTH,
          midY: (((pts[0].y + pts[1].y) / 2 - rect.top) / rect.height) * MAP_HEIGHT,
          origX: cameraRef.current.x,
          origY: cameraRef.current.y,
        };
      }
      dragRef.current.dragging = false;
      return;
    }

    dragRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: cameraRef.current.x,
      origY: cameraRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch-to-zoom on touch screens
    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const pinch = pinchStartRef.current;
      const nextScale = Math.min(9.5, Math.max(0.45, pinch.scale * (dist / pinch.dist)));
      const ratio = nextScale / pinch.scale;
      setCameraImmediate({
        scale: nextScale,
        x: pinch.midX - (pinch.midX - pinch.origX) * ratio,
        y: pinch.midY - (pinch.midY - pinch.origY) * ratio,
      });
      return;
    }

    if (!dragRef.current.dragging) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = ((e.clientX - dragRef.current.startX) / rect.width) * MAP_WIDTH;
    const dy = ((e.clientY - dragRef.current.startY) / rect.height) * MAP_HEIGHT;
    if (Math.hypot(dx, dy) > 4) {
      dragRef.current.moved = true;
    }
    setCameraImmediate({
      scale: cameraRef.current.scale,
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      const dragged = dragRef.current.moved;
      dragRef.current.dragging = false;
      if (paintFrameRef.current !== null) {
        cancelAnimationFrame(paintFrameRef.current);
        paintFrameRef.current = null;
      }
      const pending = pendingCameraRef.current;
      pendingCameraRef.current = null;
      const next = pending ?? cameraRef.current;
      paintCamera(next);
      if (next.scale !== camera.scale) {
        commitCamera(next);
      }
      if (dragged) {
        setActivePreset((prev) => (prev === null ? prev : null));
      }
    }
  };

  const handleRegionHover = useCallback((id: string) => {
    if (dragRef.current.dragging) return;
    setHoveredId(id);
  }, []);

  const handleRegionLeave = useCallback((id: string) => {
    if (dragRef.current.dragging) return;
    setHoveredId((prev) => (prev === id ? null : prev));
  }, []);

  const zoomBy = (factor: number) => {
    setActivePreset(null);
    const prev = cameraRef.current;
    const nextScale = Math.min(9.5, Math.max(0.45, prev.scale * factor));
    const ratio = nextScale / prev.scale;
    const cx = MAP_WIDTH / 2;
    const cy = MAP_HEIGHT / 2;
    animateCameraTo({
      scale: nextScale,
      x: cx - (cx - prev.x) * ratio,
      y: cy - (cy - prev.y) * ratio,
    });
  };

  // Order regions so selected & hovered & small enclosed cities (Taipei, Chiayi City, Hsinchu City, HK, Macau, Kinmen) render on top!
  const hasActiveBuilding = useMemo(
    () =>
      Object.values(territories).some(
        (st) => !!st.buildingType && st.buildingCompletesAt > Date.now()
      ),
    [territories]
  );

  useEffect(() => {
    if (!hasActiveBuilding) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasActiveBuilding]);

  const regionView = useMemo(() => {
    const unlocked = new Set<string>();
    const outOfRange = new Set<string>();
    for (const meta of TERRITORIES) {
      if (!REGION_GEOMS[meta.id]) continue;
      const isUnlocked = isTerritoryUnlocked(meta.id, territories);
      if (isUnlocked) unlocked.add(meta.id);
      const st = territories[meta.id];
      const faction = st ? st.faction : meta.originalFaction;
      if (
        isUnlocked &&
        faction !== playerFaction &&
        !getAttackEligibility(meta.id, playerFaction, territories).canAttack
      ) {
        outOfRange.add(meta.id);
      }
    }
    return { unlocked, outOfRange };
  }, [territories, playerFaction]);

  const orderedRegions = useMemo(() => {
    const priority = (id: string) => {
      if (id === selectedId) return 4;
      if (id === hoveredId) return 3;
      if (
        id === 'tw_taipei' ||
        id === 'tw_keelung' ||
        id === 'tw_hsinchu_city' ||
        id === 'tw_chiayi_city' ||
        id === 'cn_hongkong' ||
        id === 'cn_macau' ||
        id === 'cn_beijing' ||
        id === 'cn_tianjin' ||
        id === 'cn_shanghai' ||
        id === 'tw_kinmen' ||
        id === 'tw_matsu' ||
        id === 'tw_penghu'
      ) {
        return 2;
      }
      return 1;
    };
    return [...TERRITORIES]
      .filter((m) => !!REGION_GEOMS[m.id])
      .sort((a, b) => priority(a.id) - priority(b.id));
  }, [selectedId, hoveredId]);

  const { twCount, cnCount, lockedCount, activeTotal } = useMemo(() => {
    let tw = 0;
    let cn = 0;
    let locked = 0;
    for (const meta of TERRITORIES) {
      if (!isTerritoryUnlocked(meta.id, territories)) {
        locked++;
        continue;
      }
      const st = territories[meta.id];
      const f = st ? st.faction : meta.originalFaction;
      if (f === 'TW') tw++;
      else cn++;
    }
    return { twCount: tw, cnCount: cn, lockedCount: locked, activeTotal: Math.max(1, tw + cn) };
  }, [territories]);

  const twPct = Math.round((twCount / activeTotal) * 100);
  const cnPct = 100 - twPct;

  // Crisp nautical graticule lines using d3-geo projection (spanning full China inland + Strait)
  const graticule = useMemo(() => {
    const lons = [80, 90, 100, 105, 110, 115, 120, 125, 130];
    const lats = [18, 22, 26, 30, 34, 38, 42, 46, 50];
    return {
      verticals: lons.map((lon) => ({ lon, x: lonLatToSvg(lon, 25)[0] })),
      horizontals: lats.map((lat) => ({ lat, y: lonLatToSvg(118, lat)[1] })),
    };
  }, []);

  // Strait tactical median reference line
  const medianLine = useMemo(() => {
    const pts: [number, number][] = [
      [118.2, 22.4],
      [119.2, 23.6],
      [119.9, 24.8],
      [120.7, 25.9],
      [121.6, 27.0],
    ];
    return pts.map(([lon, lat]) => lonLatToSvg(lon, lat).join(',')).join(' ');
  }, []);

  // Subtle ambient sea labels & compass anchor
  const seaLabels = useMemo(
    () => [
      {
        lonLat: [119.42, 24.32] as [number, number],
        tw: '臺灣海峽',
        cn: '台湾海峡',
        rotate: -52,
        size: 7.5,
      },
      {
        lonLat: [124.2, 28.4] as [number, number],
        tw: '東 海',
        cn: '东 海',
        rotate: 0,
        size: 10,
      },
      {
        lonLat: [115.8, 19.6] as [number, number],
        tw: '南 海',
        cn: '南 海',
        rotate: 0,
        size: 11,
      },
      {
        lonLat: [124.2, 22.8] as [number, number],
        tw: '太平洋',
        cn: '太平洋',
        rotate: 0,
        size: 10,
      },
      {
        lonLat: [127.6, 36.2] as [number, number],
        tw: '朝鮮半島',
        cn: '朝鲜半岛',
        rotate: 0,
        size: 8.5,
      },
      {
        lonLat: [131.5, 32.8] as [number, number],
        tw: '日本列島',
        cn: '日本列岛',
        rotate: -28,
        size: 8.5,
      },
      {
        lonLat: [121.2, 17.5] as [number, number],
        tw: '呂宋島',
        cn: '吕宋岛',
        rotate: 0,
        size: 8,
      },
    ],
    []
  );

  const compassPos = useMemo(() => lonLatToSvg(124.5, 20.8), []);

  const hoveredMeta = hoveredId ? TERRITORIES.find((item) => item.id === hoveredId) : null;
  const hoveredState = hoveredId ? territories[hoveredId] : null;

  return (
    <div className="relative w-full h-full bg-[#06101D] overflow-hidden select-none flex flex-col">
      {/* Top Overlay: Compact Faction Territory Control Bar + Camera Presets */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-[#0B1626]/90 backdrop-blur-md border border-slate-700/60 rounded-lg px-3 py-2 flex items-center gap-3 shadow-xl">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="text-blue-400 whitespace-nowrap">
              {t(lang, 'factionTWShort')} <span className="font-mono-num">{twCount}</span>
            </span>
            <div className="w-28 sm:w-40 h-2 bg-slate-800 rounded-full overflow-hidden flex">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-300"
                style={{ width: `${twPct}%` }}
              />
              <div
                className="h-full bg-gradient-to-r from-red-500 to-rose-600 transition-all duration-300"
                style={{ width: `${cnPct}%` }}
              />
            </div>
            <span className="text-red-400 whitespace-nowrap">
              <span className="font-mono-num">{cnCount}</span> {t(lang, 'factionCNShort')}
            </span>
          </div>
          <span className="hidden sm:inline text-xs text-slate-400 font-mono-num">
            {twPct}% · {cnPct}%
            {lockedCount > 0 && (
              <span className="text-slate-500">
                {' '}· {lockedCount} {t(lang, 'inlandLockedCountLabel')}
              </span>
            )}
          </span>
        </div>

        {/* Camera Presets */}
        <div className="pointer-events-auto flex items-center gap-1 p-1 bg-[#0B1626]/90 backdrop-blur-md border border-slate-700/60 rounded-lg shadow-xl">
          {(['strait', 'taiwan', 'mainland', 'all'] as CameraPreset[]).map((preset) => {
            const labelKey =
              preset === 'all'
                ? 'cameraAll'
                : preset === 'strait'
                  ? 'cameraStrait'
                  : preset === 'taiwan'
                    ? 'cameraTaiwan'
                    : 'cameraMainland';
            return (
              <button
                key={preset}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePreset === preset
                    ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                {t(lang, labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive High-Resolution Cartographic SVG Surface */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
      >
        <svg
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          className="w-full h-full block"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            {/* Deep Maritime Bathymetry Ocean Backdrop */}
            <radialGradient id="oceanBathymetry" cx="58%" cy="68%" r="65%">
              <stop offset="0%" stopColor="#122B47" />
              <stop offset="38%" stopColor="#0C1E34" />
              <stop offset="72%" stopColor="#081526" />
              <stop offset="100%" stopColor="#050D19" />
            </radialGradient>

            {/* Taiwan Faction Rich Cobalt-Azure Shaders */}
            <linearGradient id="twFillBase" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="55%" stopColor="#1D4ED8" />
              <stop offset="100%" stopColor="#173A8C" />
            </linearGradient>
            <linearGradient id="twFillHover" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id="twFillSelected" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="50%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>

            {/* China Faction Rich Crimson-Vermilion Shaders */}
            <linearGradient id="cnFillBase" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#DC2626" />
              <stop offset="55%" stopColor="#B91C1C" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
            <linearGradient id="cnFillHover" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F87171" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
            <linearGradient id="cnFillSelected" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FCA5A5" />
              <stop offset="45%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>

            {/* Background Surrounding Landmass Terrain Gradient */}
            <linearGradient id="bgLandTerrain" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#172436" />
              <stop offset="100%" stopColor="#0F1928" />
            </linearGradient>

            {/* Diagonal Tactical Hatch for Damaged / Contested Territories */}
            <pattern
              id="siegeHatch"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="#FBBF24"
                strokeOpacity="0.28"
                strokeWidth="1.5"
              />
            </pattern>

            {/* Selected Region Luminous Gold Highlight */}
            <filter id="selectedGlow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="0" stdDeviation="2.2" floodColor="#FBBF24" floodOpacity="0.9" />
            </filter>
          </defs>

          {/* Deep Ocean Base */}
          <rect x={0} y={0} width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#oceanBathymetry)" />

          {/* Camera Transform Group (Native SVG transform for razor-sharp high-zoom vector clarity) */}
          <g
            ref={cameraGroupRef}
            transform={`translate(${cameraRef.current.x}, ${cameraRef.current.y}) scale(${cameraRef.current.scale})`}
          >
            {/* Nautical Latitude / Longitude Graticule */}
            <g opacity="0.24" stroke="#2D4A6E" strokeWidth={0.65 / Math.sqrt(camera.scale)}>
              {graticule.verticals.map((v) => (
                <line key={`v-${v.lon}`} x1={v.x} y1={-480} x2={v.x} y2={MAP_HEIGHT + 260} />
              ))}
              {graticule.horizontals.map((h) => (
                <line key={`h-${h.lat}`} x1={-680} y1={h.y} x2={MAP_WIDTH + 320} y2={h.y} />
              ))}
            </g>

            {/* Subtle Ocean Coordinate Degree Markers */}
            <g fill="#47658A" opacity="0.55" fontSize={6.5 / Math.sqrt(camera.scale)} fontFamily="var(--font-mono)">
              {graticule.verticals.map((v) => (
                <text key={`vl-${v.lon}`} x={v.x + 3 / camera.scale} y={880} pointerEvents="none">
                  {v.lon}°E
                </text>
              ))}
              {graticule.horizontals.map((h) => (
                <text key={`hl-${h.lat}`} x={12} y={h.y - 3 / camera.scale} pointerEvents="none">
                  {h.lat}°N
                </text>
              ))}
            </g>

            {/* Layer 1: Surrounding East Asia Context Countries (Japan, Korea, Philippines, Vietnam, etc.) */}
            <g>
              {mapGeometries.neighborPaths.map((nb) => (
                <path
                  key={`nb-${nb.id}`}
                  d={nb.d}
                  fill="#101B2B"
                  stroke="#1E324B"
                  strokeWidth={0.7 / Math.sqrt(camera.scale)}
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              ))}

              {/* Layer 2: Non-Theater Western & Northern China Provinces (Seamless Continental Backdrop) */}
              {mapGeometries.bgChinaPaths.map((d, idx) => (
                <path
                  key={`bgcn-${idx}`}
                  d={d}
                  fill="url(#bgLandTerrain)"
                  stroke="#223650"
                  strokeWidth={0.65 / Math.sqrt(camera.scale)}
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              ))}
            </g>

            {/* Layer 3: Subtle Bathymetric Halo Under Taiwan Island */}
            <path
              d={mapGeometries.mergedTaiwanCoast}
              fill="none"
              stroke="#38BDF8"
              strokeOpacity="0.22"
              strokeWidth={4.5 / Math.sqrt(camera.scale)}
              strokeLinejoin="round"
              pointerEvents="none"
            />

            {/* Ambient Sea & Geographic Labels */}
            <g pointerEvents="none">
              {seaLabels.map((lbl, idx) => {
                const [lx, ly] = lonLatToSvg(lbl.lonLat[0], lbl.lonLat[1]);
                return (
                  <text
                    key={`sea-${idx}`}
                    x={lx}
                    y={ly}
                    fill="#5C7FA3"
                    opacity={lbl.tw === '臺灣海峽' ? 0.55 : 0.35}
                    fontSize={lbl.size / Math.pow(camera.scale, 0.55)}
                    letterSpacing="0.28em"
                    textAnchor="middle"
                    transform={lbl.rotate ? `rotate(${lbl.rotate}, ${lx}, ${ly})` : undefined}
                  >
                    {lang === 'zh-TW' ? lbl.tw : lbl.cn}
                  </text>
                );
              })}
            </g>

            {/* Decorative Nautical Compass Rose in Pacific Corner */}
            <g
              transform={`translate(${compassPos[0]}, ${compassPos[1]}) scale(${1 / Math.sqrt(camera.scale)})`}
              opacity="0.26"
              pointerEvents="none"
            >
              <circle r="22" fill="none" stroke="#6489B2" strokeWidth="0.8" strokeDasharray="2 2" />
              <circle r="15" fill="none" stroke="#6489B2" strokeWidth="0.6" />
              <polygon points="0,-24 3,-4 0,-8 -3,-4" fill="#93C5FD" />
              <polygon points="0,24 3,4 0,8 -3,4" fill="#6489B2" />
              <polygon points="-24,0 -4,-3 -8,0 -4,3" fill="#6489B2" />
              <polygon points="24,0 4,-3 8,0 4,3" fill="#6489B2" />
              <text x="0" y="-28" textAnchor="middle" fill="#93C5FD" fontSize="6" fontFamily="var(--font-mono)">
                N
              </text>
            </g>

            {/* Taiwan Strait Tactical Median Reference Line */}
            <polyline
              points={medianLine}
              fill="none"
              stroke="#7DD3FC"
              strokeOpacity="0.28"
              strokeWidth={1.0 / Math.sqrt(camera.scale)}
              strokeDasharray={`${5 / Math.sqrt(camera.scale)} ${4 / Math.sqrt(camera.scale)}`}
              pointerEvents="none"
            />

            {/* Layer 4: All 63 Interactive Real-Border Administrative Regions (Including Frontline-Unlockable Inland China) */}
            <g>
              {orderedRegions.map((meta) => {
                const geom = REGION_GEOMS[meta.id];
                if (!geom) return null;
                return (
                  <RegionShape
                    key={meta.id}
                    meta={meta}
                    geom={geom}
                    state={territories[meta.id]}
                    unlocked={regionView.unlocked.has(meta.id)}
                    outOfRange={regionView.outOfRange.has(meta.id)}
                    selected={selectedId === meta.id}
                    hovered={hoveredId === meta.id}
                    scale={camera.scale}
                    draggingRef={dragRef}
                    onHover={handleRegionHover}
                    onLeave={handleRegionLeave}
                    onSelect={onSelect}
                  />
                );
              })}
            </g>

            {/* Layer 5: Crisp City Beacons, Labels, HP Bars & Garrison Indicators (Rendered Above Borders) */}
            <g pointerEvents="none">
              {TERRITORIES.map((meta) => {
                const geom = REGION_GEOMS[meta.id];
                if (!geom) return null;
                return (
                  <RegionLabel
                    key={`lbl-${meta.id}`}
                    meta={meta}
                    geom={geom}
                    state={territories[meta.id]}
                    unlocked={regionView.unlocked.has(meta.id)}
                    selected={selectedId === meta.id}
                    hovered={hoveredId === meta.id}
                    scale={camera.scale}
                    lang={lang}
                    nowMs={nowMs}
                  />
                );
              })}
            </g>

            {/* Layer 6: Animated Tactical Strike Arcs, Impact Rings & Inland Unlock Shockwaves */}
            {strikes.map((fx) => {
              const [tx, ty] = lonLatToSvg(fx.toLonLat[0], fx.toLonLat[1]);
              if (fx.isUnlock) {
                return (
                  <g key={fx.id} pointerEvents="none">
                    <circle
                      cx={tx}
                      cy={ty}
                      r={28 / Math.sqrt(camera.scale)}
                      fill="none"
                      stroke="#EF4444"
                      strokeWidth={2.6 / Math.sqrt(camera.scale)}
                      className="animate-strike-ring"
                      style={{ transformOrigin: `${tx}px ${ty}px` }}
                    />
                    <circle
                      cx={tx}
                      cy={ty}
                      r={16 / Math.sqrt(camera.scale)}
                      fill="none"
                      stroke="#FBBF24"
                      strokeWidth={1.8 / Math.sqrt(camera.scale)}
                      className="animate-strike-ring"
                      style={{ transformOrigin: `${tx}px ${ty}px` }}
                    />
                    <text
                      x={tx}
                      y={ty - 14 / Math.sqrt(camera.scale)}
                      textAnchor="middle"
                      fill="#FCA5A5"
                      fontSize={12 / Math.sqrt(camera.scale)}
                      fontWeight={700}
                      style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
                    >
                      {lang === 'zh-TW' ? '內陸戰區解鎖' : '内陆战区解锁'}
                    </text>
                  </g>
                );
              }
              const strokeColor = fx.faction === 'TW' ? '#60A5FA' : '#F87171';
              return (
                <g key={fx.id} pointerEvents="none">
                  {fx.fromLonLat &&
                    (() => {
                      const [sx, sy] = lonLatToSvg(fx.fromLonLat[0], fx.fromLonLat[1]);
                      const mx = (sx + tx) / 2;
                      const my = Math.min(sy, ty) - 38 / Math.sqrt(camera.scale);
                      return (
                        <path
                          d={`M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`}
                          fill="none"
                          stroke={fx.isCampaign ? '#FBBF24' : strokeColor}
                          strokeWidth={(fx.isCampaign ? 2.6 : 1.6) / Math.sqrt(camera.scale)}
                          strokeDasharray={`${5 / Math.sqrt(camera.scale)} ${3 / Math.sqrt(camera.scale)}`}
                          opacity="0.92"
                        />
                      );
                    })()}
                  <circle
                    cx={tx}
                    cy={ty}
                    r={(fx.isCampaign ? 22 : 13) / Math.sqrt(camera.scale)}
                    fill="none"
                    stroke={fx.captured ? '#FBBF24' : strokeColor}
                    strokeWidth={2 / Math.sqrt(camera.scale)}
                    className="animate-strike-ring"
                    style={{ transformOrigin: `${tx}px ${ty}px` }}
                  />
                  <text
                    x={tx}
                    y={ty - 10 / Math.sqrt(camera.scale)}
                    textAnchor="middle"
                    fill={fx.captured ? '#FDE68A' : '#FFFFFF'}
                    fontSize={12 / Math.sqrt(camera.scale)}
                    fontWeight={700}
                    style={{ textShadow: '0 2px 5px rgba(0,0,0,0.95)' }}
                  >
                    -{fx.damage}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Bottom Left: Hover Readout + Clean Legend */}
      <div className="absolute bottom-3 left-3 z-20 flex flex-col gap-2 pointer-events-none">
        {hoveredMeta && hoveredState && (() => {
          const hoveredUnlocked = isTerritoryUnlocked(hoveredMeta.id, territories);
          const hoveredCoastal = isCoastalTerritory(hoveredMeta.id);
          const hoveredElig = hoveredUnlocked
            ? getAttackEligibility(hoveredMeta.id, playerFaction, territories)
            : null;
          const launchMeta =
            hoveredElig?.launchFromId ? TERRITORY_META_MAP[hoveredElig.launchFromId] : null;
          return (
            <div className="bg-[#0B1626]/95 backdrop-blur-md border border-slate-700/70 rounded-lg px-3.5 py-2.5 text-xs shadow-2xl max-w-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="font-semibold text-white">
                  {lang === 'zh-TW' ? hoveredMeta.nameTw : hoveredMeta.nameCn}
                </span>
                {hoveredUnlocked ? (
                  <span
                    className={`font-medium ${
                      hoveredState.faction === 'TW' ? 'text-blue-400' : 'text-red-400'
                    }`}
                  >
                    {hoveredState.faction === 'TW' ? t(lang, 'factionTW') : t(lang, 'factionCN')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-400">
                    <Lock className="w-3 h-3" />
                    {t(lang, 'inlandLockedBadge')}
                  </span>
                )}
              </div>
              {hoveredUnlocked ? (
                <>
                  <div className="mt-1 flex items-center gap-2 text-slate-400 font-mono-num">
                    <span>
                      HP {hoveredState.controlHp}/{hoveredState.maxHp}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Shield className="w-3 h-3 text-emerald-400" />
                      {hoveredState.garrisonPower}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={hoveredCoastal ? 'text-sky-400' : 'text-slate-400'}>
                      {hoveredCoastal ? t(lang, 'coastalTag') : t(lang, 'landlockedTag')}
                    </span>
                    {hoveredState.buildingType && hoveredState.buildingCompletesAt > nowMs && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-amber-400">
                          <Hammer className="w-3 h-3" />
                        </span>
                      </>
                    )}
                  </div>
                  {hoveredElig && hoveredState.faction !== playerFaction && (
                    <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 text-[11px] flex items-center gap-1.5">
                      {hoveredElig.canAttack ? (
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            hoveredElig.mode === 'sea' ? 'text-sky-300' : 'text-emerald-300'
                          }`}
                        >
                          {hoveredElig.mode === 'sea' ? (
                            <Anchor className="w-3 h-3 shrink-0" />
                          ) : (
                            <Compass className="w-3 h-3 shrink-0" />
                          )}
                          {hoveredElig.mode === 'sea'
                            ? t(lang, 'attackRouteSea')
                            : t(lang, 'attackRouteLand')}
                          {launchMeta && (
                            <span className="text-slate-400 font-normal">
                              ({lang === 'zh-TW' ? launchMeta.nameTw : launchMeta.nameCn})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-300/90">
                          <Lock className="w-3 h-3 shrink-0" />
                          {hoveredElig.reason === 'need_coastal_port'
                            ? t(lang, 'blockedNeedPortTitle')
                            : t(lang, 'blockedNeedAdjacencyTitle')}
                        </span>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="mt-1 text-[11px] text-slate-400 leading-snug">
                  {lang === 'zh-TW'
                    ? '點擊查看推進路線，佔領相鄰省份即可由黑轉紅解鎖'
                    : '点击查看推进路线，占领相邻省份即可由黑转红解锁'}
                </div>
              )}
            </div>
          );
        })()}

        <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-400 bg-[#0B1626]/85 backdrop-blur-sm border border-slate-800/80 rounded-md px-3 py-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" />
            {t(lang, 'factionTW')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-500 inline-block" />
            {t(lang, 'factionCN')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#172436] border border-slate-600 inline-block" />
            {t(lang, 'inlandLockedBadge')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
            {t(lang, 'tabGarrison')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
            {t(lang, 'underConstruction')}
          </span>
        </div>
      </div>

      {/* Bottom Right: Zoom Controls */}
      <div className="absolute bottom-3 right-3 z-20 flex flex-col gap-1 bg-[#0B1626]/92 backdrop-blur-md border border-slate-700/60 rounded-lg p-1 shadow-xl">
        <button
          type="button"
          onClick={() => zoomBy(1.38)}
          aria-label="Zoom in"
          className="w-9 h-9 flex items-center justify-center rounded-md text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.72)}
          aria-label="Zoom out"
          className="w-9 h-9 flex items-center justify-center rounded-md text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => applyPreset('strait')}
          aria-label="Center Strait"
          className="w-9 h-9 flex items-center justify-center rounded-md text-amber-400 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const StraitMap = React.memo(StraitMapView);
