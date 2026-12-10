import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  HelpCircle,
  Sparkles,
  CheckCircle2,
  EyeOff,
  Compass,
  Link2Off,
  Move,
  RotateCcw,
} from 'lucide-react';
import { AntEdge, AntNode, ReportData, UniversityDataset } from '../../types/libant';
import { BOTTLENECK_META } from '../../utils/antEngine';

interface AntNetworkTabProps {
  dataset: UniversityDataset;
  report: ReportData;
}

type SelectedItem =
  | { kind: 'node'; item: AntNode }
  | { kind: 'edge'; item: AntEdge };

interface Point {
  x: number;
  y: number;
}

/** 확장된 SVG 캔버스 크기 (요소 간 충분한 여백 확보) */
const CANVAS_W = 1120;
const CANVAS_H = 640;
const HUMAN_RADIUS = 48;
const NONHUMAN_HALF_W = 72;
const NONHUMAN_HALF_H = 34;

/**
 * 기존 좌표(920×520 기준 또는 AI 생성 좌표)를 확장된 1120×640 캔버스로 매핑하고,
 * 노드 간 최소 거리를 보장하는 반복 충돌 해소(Repulsion)를 적용합니다.
 */
function computeInitialPositions(nodes: AntNode[]): Record<string, Point> {
  const positions: Record<string, Point> = {};

  for (const node of nodes) {
    // 기존 920×520 좌표계를 여백 있는 1120×640 좌표계로 균등 확장
    const scaledX = 95 + (Math.min(Math.max(node.x, 40), 880) / 920) * (CANVAS_W - 190);
    const scaledY = 85 + (Math.min(Math.max(node.y, 40), 480) / 520) * (CANVAS_H - 170);
    positions[node.id] = { x: scaledX, y: scaledY };
  }

  // 노드끼리 너무 가까운 경우 밀어내어 겹침 방지
  const ids = nodes.map((n) => n.id);
  const minDistX = 185;
  const minDistY = 128;

  for (let iter = 0; iter < 30; iter += 1) {
    let moved = false;
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = positions[ids[i]];
        const b = positions[ids[j]];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        if (absDx < minDistX && absDy < minDistY) {
          const pushX = (minDistX - absDx) * 0.25 * (dx >= 0 ? 1 : -1 || 1);
          const pushY = (minDistY - absDy) * 0.25 * (dy >= 0 ? 1 : -1 || 1);
          a.x = clamp(a.x - pushX, 90, CANVAS_W - 90);
          b.x = clamp(b.x + pushX, 90, CANVAS_W - 90);
          a.y = clamp(a.y - pushY, 75, CANVAS_H - 75);
          b.y = clamp(b.y + pushY, 75, CANVAS_H - 75);
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  return positions;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * 노드 중심에서 목표 방향(dx, dy)으로 나갔을 때 노드 테두리까지의 오프셋 거리를 계산합니다.
 */
function getNodeBorderOffset(node: AntNode, dx: number, dy: number): number {
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  if (node.actorType === 'human') {
    return HUMAN_RADIUS + 6;
  }

  // 둥근 사각형 경계와의 교점 거리 계산
  const tx = Math.abs(ux) > 0.001 ? NONHUMAN_HALF_W / Math.abs(ux) : Infinity;
  const ty = Math.abs(uy) > 0.001 ? NONHUMAN_HALF_H / Math.abs(uy) : Infinity;
  return Math.min(tx, ty) + 7;
}

/**
 * 점 P에서 선분 AB까지의 최단 거리와 투영 비율 t(0~1)를 반환합니다.
 */
function pointToSegmentDistance(
  p: Point,
  a: Point,
  b: Point
): { distance: number; t: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abLenSq = abx * abx + aby * aby || 1;
  const t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / abLenSq;
  const clampedT = clamp(t, 0, 1);
  const projX = a.x + abx * clampedT;
  const projY = a.y + aby * clampedT;
  return {
    distance: Math.hypot(p.x - projX, p.y - projY),
    t,
  };
}

/**
 * 탭 1: ANT 네트워크 & 사각지대 맵
 * - SVG 기반 인터랙티브 노드-링크 다이어그램 (자동 비겹침 + 곡선 우회 + 클릭 앤 드래그)
 *   · 인간 행위자: 원형 / 비인간 행위자: 둥근 사각형
 *   · 강한 연결: 초록 실선(#059669) / 단절: 빨간 점선(#DC2626) + 경고 아이콘 / 약한 연결: 앰버(#D97706)
 *   · 소외된 행위자: 흐린 회색 노드
 * - 우측 사이드 패널: 클릭한 노드/엣지의 ANT 해석 & 현장 사각지대 질문
 * - 하단: 보고서 사각지대(Blind Spot) 진단 카드 3종
 */
export const AntNetworkTab: React.FC<AntNetworkTabProps> = ({ dataset, report }) => {
  const [selected, setSelected] = useState<SelectedItem | null>(null);
  const [nodePositions, setNodePositions] = useState<Record<string, Point>>(() =>
    computeInitialPositions(report.antNodes)
  );
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragInfoRef = useRef<{
    nodeId: string;
    pointerId: number;
    startSvgX: number;
    startSvgY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // 대학이나 연도가 바뀔 때 노드 위치 초기화 및 대표 단절 엣지 자동 선택
  useEffect(() => {
    setNodePositions(computeInitialPositions(report.antNodes));
    setDraggingNodeId(null);
    dragInfoRef.current = null;

    const firstBrokenEdge = report.antEdges.find((e) => e.status === 'broken');
    if (firstBrokenEdge) {
      setSelected({ kind: 'edge', item: firstBrokenEdge });
      return;
    }
    const firstWarnNode = report.antNodes.find(
      (n) => n.status === 'warning' || n.status === 'marginalized'
    );
    if (firstWarnNode) {
      setSelected({ kind: 'node', item: firstWarnNode });
      return;
    }
    if (report.antNodes[0]) {
      setSelected({ kind: 'node', item: report.antNodes[0] });
    }
  }, [dataset.id, report.year, report.antEdges, report.antNodes]);

  /** 브라우저 화면 좌표를 SVG viewBox 내부 좌표로 변환 */
  const clientToSvgPoint = (clientX: number, clientY: number): Point | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  };

  /** 노드 포인터 다운(드래그 시작) */
  const handleNodePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    node: AntNode
  ) => {
    e.stopPropagation();
    const svgPt = clientToSvgPoint(e.clientX, e.clientY);
    if (!svgPt) return;

    const currentPos = nodePositions[node.id] ?? { x: node.x, y: node.y };
    dragInfoRef.current = {
      nodeId: node.id,
      pointerId: e.pointerId,
      startSvgX: svgPt.x,
      startSvgY: svgPt.y,
      origX: currentPos.x,
      origY: currentPos.y,
      moved: false,
    };
    setDraggingNodeId(node.id);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };

  /** SVG 포인터 이동(노드 위치 실시간 업데이트) */
  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const info = dragInfoRef.current;
    if (!info) return;

    const svgPt = clientToSvgPoint(e.clientX, e.clientY);
    if (!svgPt) return;

    const dx = svgPt.x - info.startSvgX;
    const dy = svgPt.y - info.startSvgY;
    if (!info.moved && Math.hypot(dx, dy) > 4) {
      info.moved = true;
    }

    if (info.moved) {
      const nextX = clamp(info.origX + dx, 84, CANVAS_W - 84);
      const nextY = clamp(info.origY + dy, 66, CANVAS_H - 66);
      setNodePositions((prev) => ({
        ...prev,
        [info.nodeId]: { x: nextX, y: nextY },
      }));
    }
  };

  /** 포인터 업/취소(드래그 종료 또는 단순 클릭 선택 처리) */
  const handleSvgPointerUp = () => {
    const info = dragInfoRef.current;
    if (!info) return;

    if (!info.moved) {
      const clickedNode = report.antNodes.find((n) => n.id === info.nodeId);
      if (clickedNode) {
        setSelected({ kind: 'node', item: clickedNode });
      }
    }

    dragInfoRef.current = null;
    setDraggingNodeId(null);
  };

  /** 노드 배치를 초기 비겹침 상태로 복원 */
  const handleResetLayout = () => {
    setNodePositions(computeInitialPositions(report.antNodes));
  };

  const nodeMap = useMemo(
    () => new Map<string, AntNode>(report.antNodes.map((n) => [n.id, n])),
    [report.antNodes]
  );

  /**
   * 모든 엣지의 경로(직선 또는 중간 노드 우회 베지어 곡선)와
   * 서로 겹치지 않는 라벨 배지 좌표를 실시간 계산합니다.
   */
  const computedEdges = useMemo(() => {
    const results: Array<{
      edge: AntEdge;
      pathD: string;
      labelX: number;
      labelY: number;
      badgeWidth: number;
      displayLabel: string;
    }> = [];

    // 이미 배치된 라벨 배지 박스 목록 (라벨끼리 겹침 방지용)
    const placedLabels: Array<{ x: number; y: number; w: number; h: number }> = [];

    for (const edge of report.antEdges) {
      const source = nodeMap.get(edge.source);
      const target = nodeMap.get(edge.target);
      if (!source || !target) continue;

      const pSrc = nodePositions[source.id] ?? { x: source.x, y: source.y };
      const pTgt = nodePositions[target.id] ?? { x: target.x, y: target.y };

      const dx = pTgt.x - pSrc.x;
      const dy = pTgt.y - pSrc.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;

      // 1) 직선 경로 위에 다른 노드가 방해하고 있는지 검사
      const blockingNodes = report.antNodes.filter((other) => {
        if (other.id === source.id || other.id === target.id) return false;
        const pOther = nodePositions[other.id] ?? { x: other.x, y: other.y };
        const { distance, t } = pointToSegmentDistance(pOther, pSrc, pTgt);
        return t > 0.12 && t < 0.88 && distance < 78;
      });

      // 반대 방향 엣지가 함께 존재하는지 확인
      const hasReverse = report.antEdges.some(
        (e) => e.source === edge.target && e.target === edge.source
      );

      let curveOffset = 0;
      if (blockingNodes.length > 0) {
        // 위/아래(±수직 방향) 중 다른 노드들과 더 멀리 떨어지는 쪽으로 아치형 우회
        const midBase = { x: (pSrc.x + pTgt.x) / 2, y: (pSrc.y + pTgt.y) / 2 };
        const candPos = { x: midBase.x + nx * 118, y: midBase.y + ny * 118 };
        const candNeg = { x: midBase.x - nx * 118, y: midBase.y - ny * 118 };

        const scoreSide = (pt: Point) => {
          // 캔버스 밖으로 너무 나가면 패널티
          const outPenalty =
            pt.x < 60 || pt.x > CANVAS_W - 60 || pt.y < 40 || pt.y > CANVAS_H - 40
              ? -500
              : 0;
          const minNodeDist = Math.min(
            ...report.antNodes.map((n) => {
              const np = nodePositions[n.id] ?? { x: n.x, y: n.y };
              return Math.hypot(pt.x - np.x, pt.y - np.y);
            })
          );
          return minNodeDist + outPenalty;
        };

        curveOffset = scoreSide(candPos) >= scoreSide(candNeg) ? 120 : -120;
      } else if (hasReverse) {
        curveOffset = 46;
      }

      // 2) 제어점(Control Point) 및 시작/끝 경계점 계산
      const ctrlX = (pSrc.x + pTgt.x) / 2 + nx * curveOffset;
      const ctrlY = (pSrc.y + pTgt.y) / 2 + ny * curveOffset;

      const startDirX = curveOffset !== 0 ? ctrlX - pSrc.x : dx;
      const startDirY = curveOffset !== 0 ? ctrlY - pSrc.y : dy;
      const startLen = Math.hypot(startDirX, startDirY) || 1;
      const startOffset = getNodeBorderOffset(source, startDirX, startDirY);
      const x1 = pSrc.x + (startDirX / startLen) * startOffset;
      const y1 = pSrc.y + (startDirY / startLen) * startOffset;

      const endDirX = curveOffset !== 0 ? pTgt.x - ctrlX : dx;
      const endDirY = curveOffset !== 0 ? pTgt.y - ctrlY : dy;
      const endLen = Math.hypot(endDirX, endDirY) || 1;
      const endOffset = getNodeBorderOffset(target, -endDirX, -endDirY);
      const x2 = pTgt.x - (endDirX / endLen) * endOffset;
      const y2 = pTgt.y - (endDirY / endLen) * endOffset;

      const pathD =
        curveOffset !== 0
          ? `M ${x1} ${y1} Q ${ctrlX} ${ctrlY} ${x2} ${y2}`
          : `M ${x1} ${y1} L ${x2} ${y2}`;

      // 3) 베지어 곡선 중앙점(t = 0.5)에 라벨 배지 배치
      let labelX =
        curveOffset !== 0 ? 0.25 * x1 + 0.5 * ctrlX + 0.25 * x2 : (x1 + x2) / 2;
      let labelY =
        curveOffset !== 0 ? 0.25 * y1 + 0.5 * ctrlY + 0.25 * y2 : (y1 + y2) / 2;

      const displayLabel =
        edge.label.length > 13 ? `${edge.label.slice(0, 12)}…` : edge.label;
      const badgeWidth = Math.max(
        96,
        Math.min(138, displayLabel.length * 8.5 + (edge.status === 'broken' ? 32 : 20))
      );
      const badgeHeight = 24;

      // 4) 다른 라벨 배지 또는 노드와 겹치면 수직 오프셋으로 살짝 회피
      for (let step = 0; step < 6; step += 1) {
        const collidesLabel = placedLabels.some(
          (pl) =>
            Math.abs(labelX - pl.x) < (badgeWidth + pl.w) / 2 + 8 &&
            Math.abs(labelY - pl.y) < (badgeHeight + pl.h) / 2 + 6
        );
        const collidesNode = report.antNodes.some((n) => {
          const np = nodePositions[n.id] ?? { x: n.x, y: n.y };
          const halfW = n.actorType === 'human' ? HUMAN_RADIUS : NONHUMAN_HALF_W;
          const halfH = n.actorType === 'human' ? HUMAN_RADIUS : NONHUMAN_HALF_H;
          return (
            Math.abs(labelX - np.x) < halfW + badgeWidth / 2 - 4 &&
            Math.abs(labelY - np.y) < halfH + badgeHeight / 2 - 2
          );
        });

        if (!collidesLabel && !collidesNode) break;
        const dir = step % 2 === 0 ? -1 : 1;
        const mag = Math.floor(step / 2 + 1) * 28;
        labelY = clamp(labelY + dir * mag, 26, CANVAS_H - 26);
      }

      placedLabels.push({ x: labelX, y: labelY, w: badgeWidth, h: badgeHeight });
      results.push({ edge, pathD, labelX, labelY, badgeWidth, displayLabel });
    }

    return results;
  }, [report.antEdges, report.antNodes, nodeMap, nodePositions]);

  const brokenCount = report.antEdges.filter((e) => e.status === 'broken').length;
  const marginalizedCount = report.antNodes.filter(
    (n) => n.status === 'marginalized'
  ).length;
  const bottleneckMeta = BOTTLENECK_META[dataset.primaryBottleneck];

  /** 노드 상태별 스타일 반환 */
  const getNodeColors = (node: AntNode, isSelected: boolean) => {
    if (node.status === 'marginalized') {
      return {
        fill: '#F1F5F9',
        stroke: isSelected ? '#1E3A8A' : '#94A3B8',
        text: '#475569',
        subText: '#64748B',
        opacity: 0.88,
        dash: '4 3',
      };
    }
    if (node.status === 'warning') {
      return {
        fill: '#FEF2F2',
        stroke: isSelected ? '#1E3A8A' : '#DC2626',
        text: '#991B1B',
        subText: '#DC2626',
        opacity: 1,
        dash: undefined,
      };
    }
    return {
      fill: '#FFFFFF',
      stroke: isSelected ? '#1E3A8A' : '#059669',
      text: '#0F172A',
      subText: '#059669',
      opacity: 1,
      dash: undefined,
    };
  };

  /** 엣지 상태별 스타일 반환 */
  const getEdgeStyle = (edge: AntEdge) => {
    if (edge.status === 'broken') {
      return {
        stroke: '#DC2626',
        dash: '7 5',
        width: 2.6,
        badgeBg: '#FEE2E2',
        badgeBorder: '#DC2626',
        badgeText: '#991B1B',
      };
    }
    if (edge.status === 'weak') {
      return {
        stroke: '#D97706',
        dash: '4 4',
        width: 2.2,
        badgeBg: '#FEF3C7',
        badgeBorder: '#D97706',
        badgeText: '#92400E',
      };
    }
    return {
      stroke: '#059669',
      dash: undefined,
      width: 2.2,
      badgeBg: '#ECFDF5',
      badgeBorder: '#059669',
      badgeText: '#065F46',
    };
  };

  return (
    <div className="space-y-6">
      {/* 상단 진단 요약 KPI 스트립 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">핵심 병목 유형 (자동 판별)</div>
          <div className="mt-1 text-base font-bold text-[#1E3A8A]">{bottleneckMeta.label}</div>
          <div className="mt-1 text-[11px] text-slate-500">
            설득 대상: {bottleneckMeta.targetDepartment}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">
            {report.year}년 종합 달성률
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {report.overallRate.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {report.totalScore.toFixed(1)} / {report.maxTotalScore}점 기준
          </div>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/50 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-red-700">
            <span>번역 실패 · 단절 연결</span>
            <Link2Off className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-red-700">{brokenCount}건</div>
          <div className="mt-0.5 text-[11px] text-red-600">
            빨간 점선 클릭 시 원인·설득 논점 확인
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-amber-800">
            <span>소외된 행위자 · 사각지대</span>
            <EyeOff className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-800">
            {marginalizedCount}개 노드 · {report.blindSpots.length}건
          </div>
          <div className="mt-0.5 text-[11px] text-amber-700">
            점수표에 숨겨진 현장 점검 포인트
          </div>
        </div>
      </div>

      {/* 메인 영역: 좌측 SVG 네트워크 맵 + 우측 ANT 상세 해석 패널 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 좌측: 인터랙티브 SVG ANT 네트워크 맵 */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                행위자-네트워크(ANT) 번역 및 단절 구조도 ({report.year}년)
              </h2>
              <p className="text-xs text-slate-500">
                노드를 <strong>클릭 앤 드래그</strong>하여 위치를 자유롭게 조절하고, 클릭하여 우측 ANT 해석을 확인하세요.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1E3A8A]">
                <Move className="h-3.5 w-3.5" />
                <span>드래그 이동 · 클릭 탐색</span>
              </div>
              <button
                type="button"
                onClick={handleResetLayout}
                title="노드 위치를 초기 자동 배치로 되돌립니다"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                <span>위치 초기화</span>
              </button>
            </div>
          </div>

          {/* SVG 캔버스 */}
          <div className="relative overflow-x-auto bg-slate-50/60 p-3">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerCancel={handleSvgPointerUp}
              className={`mx-auto h-auto w-full min-w-[740px] touch-none select-none ${
                draggingNodeId ? 'cursor-grabbing' : ''
              }`}
              role="img"
              aria-label="대학도서관 ANT 행위자-네트워크 다이어그램"
            >
              <defs>
                {/* 은은한 컨설팅 그리드 배경 */}
                <pattern
                  id="ant-grid"
                  width="28"
                  height="28"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 28 0 L 0 0 0 28"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="0.7"
                  />
                </pattern>
                <marker
                  id="arrow-strong"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669" />
                </marker>
                <marker
                  id="arrow-broken"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
                </marker>
                <marker
                  id="arrow-weak"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706" />
                </marker>
                <marker
                  id="arrow-selected"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#1E3A8A" />
                </marker>
              </defs>

              <rect width={CANVAS_W} height={CANVAS_H} fill="url(#ant-grid)" rx="12" />

              {/* 1) 엣지(연결선) 경로 레이어 */}
              {computedEdges.map(({ edge, pathD }) => {
                const style = getEdgeStyle(edge);
                const isSelected =
                  selected?.kind === 'edge' && selected.item.id === edge.id;

                const markerId = isSelected
                  ? 'url(#arrow-selected)'
                  : edge.status === 'broken'
                  ? 'url(#arrow-broken)'
                  : edge.status === 'weak'
                  ? 'url(#arrow-weak)'
                  : 'url(#arrow-strong)';

                return (
                  <g
                    key={`path-${edge.id}`}
                    onClick={() => setSelected({ kind: 'edge', item: edge })}
                    className="cursor-pointer"
                  >
                    {/* 클릭 영역 확대용 투명 히트패스 */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={18}
                    />
                    {/* 실제 연결선 (직선 또는 노드 우회 베지어 곡선) */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isSelected ? '#1E3A8A' : style.stroke}
                      strokeWidth={isSelected ? 3.5 : style.width}
                      strokeDasharray={style.dash}
                      markerEnd={markerId}
                    />
                  </g>
                );
              })}

              {/* 2) 노드(인간=원형, 비인간=둥근 사각형) 레이어 - 드래그 가능 */}
              {report.antNodes.map((node) => {
                const pos = nodePositions[node.id] ?? { x: node.x, y: node.y };
                const isSelected =
                  selected?.kind === 'node' && selected.item.id === node.id;
                const isDragging = draggingNodeId === node.id;
                const colors = getNodeColors(node, isSelected);

                // 긴 텍스트가 원/사각형 테두리를 넘지 않도록 폰트 크기 자동 조절
                const labelText =
                  node.label.length > 11 ? `${node.label.slice(0, 10)}…` : node.label;
                const labelFontSize = labelText.length >= 8 ? 10.5 : 12;
                const subText =
                  node.subLabel.length > 13
                    ? `${node.subLabel.slice(0, 12)}…`
                    : node.subLabel;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onPointerDown={(e) => handleNodePointerDown(e, node)}
                    className={isDragging ? 'cursor-grabbing' : 'cursor-grab'}
                    opacity={colors.opacity}
                  >
                    {/* 선택 또는 드래그 시 외곽 하이라이트 링 */}
                    {(isSelected || isDragging) &&
                      (node.actorType === 'human' ? (
                        <circle
                          r={HUMAN_RADIUS + 6}
                          fill="none"
                          stroke="#1E3A8A"
                          strokeWidth={2.5}
                          strokeOpacity={0.35}
                        />
                      ) : (
                        <rect
                          x={-(NONHUMAN_HALF_W + 6)}
                          y={-(NONHUMAN_HALF_H + 6)}
                          width={(NONHUMAN_HALF_W + 6) * 2}
                          height={(NONHUMAN_HALF_H + 6) * 2}
                          rx={18}
                          fill="none"
                          stroke="#1E3A8A"
                          strokeWidth={2.5}
                          strokeOpacity={0.35}
                        />
                      ))}

                    {/* 본체 도형: 인간(원형) vs 비인간(둥근 사각형) */}
                    {node.actorType === 'human' ? (
                      <circle
                        r={HUMAN_RADIUS}
                        fill={colors.fill}
                        stroke={colors.stroke}
                        strokeWidth={isSelected ? 3 : 2.2}
                        strokeDasharray={colors.dash}
                      />
                    ) : (
                      <rect
                        x={-NONHUMAN_HALF_W}
                        y={-NONHUMAN_HALF_H}
                        width={NONHUMAN_HALF_W * 2}
                        height={NONHUMAN_HALF_H * 2}
                        rx={14}
                        fill={colors.fill}
                        stroke={colors.stroke}
                        strokeWidth={isSelected ? 3 : 2.2}
                        strokeDasharray={colors.dash}
                      />
                    )}

                    {/* 유형 소형 태그 */}
                    <text
                      y={-17}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="600"
                      fill="#64748B"
                    >
                      {node.actorType === 'human' ? '인간 행위자' : '비인간 행위자'}
                    </text>

                    {/* 행위자 명칭 */}
                    <text
                      y={2}
                      textAnchor="middle"
                      fontSize={labelFontSize}
                      fontWeight="800"
                      fill={colors.text}
                    >
                      {labelText}
                    </text>

                    {/* 핵심 요약 수치 */}
                    <text
                      y={19}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill={colors.subText}
                    >
                      {subText}
                    </text>
                  </g>
                );
              })}

              {/* 3) 엣지 라벨 배지 레이어 (항상 최상단에 깔끔하게 표시, 비겹침 보정됨) */}
              {computedEdges.map(({ edge, labelX, labelY, badgeWidth, displayLabel }) => {
                const style = getEdgeStyle(edge);
                const isSelected =
                  selected?.kind === 'edge' && selected.item.id === edge.id;
                const halfW = badgeWidth / 2;

                return (
                  <g
                    key={`label-${edge.id}`}
                    transform={`translate(${labelX}, ${labelY})`}
                    onClick={() => setSelected({ kind: 'edge', item: edge })}
                    className="cursor-pointer"
                  >
                    <rect
                      x={-halfW}
                      y={-12}
                      width={badgeWidth}
                      height={24}
                      rx={12}
                      fill={isSelected ? '#1E3A8A' : style.badgeBg}
                      stroke={isSelected ? '#1E3A8A' : style.badgeBorder}
                      strokeWidth={isSelected ? 1.8 : 1.1}
                    />
                    {edge.status === 'broken' && (
                      <g transform={`translate(${-halfW + 12}, 0)`}>
                        <circle r={7} fill="#DC2626" />
                        <text
                          textAnchor="middle"
                          dy="3.5"
                          fontSize="10"
                          fontWeight="800"
                          fill="#FFFFFF"
                        >
                          !
                        </text>
                      </g>
                    )}
                    <text
                      x={edge.status === 'broken' ? 7 : 0}
                      y={3.5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={isSelected ? '#FFFFFF' : style.badgeText}
                    >
                      {displayLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* 하단 범례 */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-[#059669] bg-white" />
              인간 행위자 (원형)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-5 rounded-sm border-2 border-[#059669] bg-white" />
              비인간 행위자 (둥근 사각형)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-5 bg-[#059669]" />
              강한 연결
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-5 border-t-2 border-dashed border-[#DC2626]" />
              번역 실패 / 단절
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-5 border-t-2 border-dashed border-[#D97706]" />
              약화 주의
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-full border border-dashed border-slate-400 bg-slate-100" />
              소외된 행위자
            </span>
          </div>
        </div>

        {/* 우측: 선택된 노드/엣지의 ANT 상세 해석 패널 */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-4">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1E3A8A]">
              <Compass className="h-4 w-4" />
              <span>ANT 정밀 진단 패널</span>
            </div>
            <h3 className="mt-1 text-base font-bold text-slate-900">
              {selected
                ? selected.kind === 'node'
                  ? `${selected.item.label} (${selected.item.actorType === 'human' ? '인간 행위자' : '비인간 행위자'})`
                  : `연결선: ${selected.item.label}`
                : '노드 또는 연결선을 선택하세요'}
            </h3>
          </div>

          {selected ? (
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* 상태 배지 */}
              <div className="flex flex-wrap items-center gap-2">
                {selected.kind === 'node' ? (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        selected.item.status === 'warning'
                          ? 'bg-red-100 text-red-700'
                          : selected.item.status === 'marginalized'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {selected.item.status === 'warning'
                        ? '병목 · 경고 상태'
                        : selected.item.status === 'marginalized'
                        ? '소외된 행위자'
                        : '정상 작동 중'}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {selected.item.relatedMetricSummary}
                    </span>
                  </>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      selected.item.status === 'broken'
                        ? 'bg-red-100 text-red-700'
                        : selected.item.status === 'weak'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {selected.item.status === 'broken'
                      ? '번역 실패 / 단절'
                      : selected.item.status === 'weak'
                      ? '연결 약화 주의'
                      : '강한 번역 연결'}
                  </span>
                )}
              </div>

              {/* ANT 해석 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A]">
                  <Sparkles className="h-4 w-4" />
                  <span>ANT 해석: 왜 이곳이 막혔는가?</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
                  {selected.item.antInterpretation}
                </p>
              </div>

              {/* 사각지대 질문 */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <HelpCircle className="h-4 w-4 text-amber-600" />
                  <span>보고서에 없는 사각지대 질문 (현장 점검 포인트)</span>
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-amber-950">
                  {selected.item.blindSpotQuestions.map((q, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[10px] font-bold text-amber-900">
                        {idx + 1}
                      </span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 엣지 선택 시 본부 설득 포인트 추가 표시 */}
              {selected.kind === 'edge' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>본부 설득 번역 포인트</span>
                  </div>
                  <p className="text-xs leading-relaxed text-emerald-900">
                    {selected.item.persuasionPoint}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-400">
              좌측 다이어그램의 노드나 연결선을 클릭해 상세 진단을 확인하세요.
            </div>
          )}
        </div>
      </div>

      {/* 하단: 보고서 사각지대(Blind Spot) 진단 카드 3종 */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              보고서 사각지대(Blind Spot) 진단 카드
            </h3>
            <p className="text-xs text-slate-500">
              단순 점수표에는 드러나지 않는 구조적 모순과 현장 추가 확인 포인트를 자동 도출했습니다.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {report.blindSpots.slice(0, 3).map((card) => {
            const isCritical = card.severity === 'critical';
            const borderClass = isCritical
              ? 'border-red-200 bg-white'
              : card.severity === 'warning'
              ? 'border-amber-200 bg-white'
              : 'border-slate-200 bg-white';
            const badgeClass = isCritical
              ? 'bg-red-100 text-red-700'
              : card.severity === 'warning'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-blue-100 text-[#1E3A8A]';

            return (
              <article
                key={card.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs transition hover:shadow-md ${borderClass}`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      <span>
                        {isCritical
                          ? '핵심 구조 모순'
                          : card.severity === 'warning'
                          ? '잠재 사각지대'
                          : '현장 점검 권고'}
                      </span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      {BOTTLENECK_META[card.category].shortLabel}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold leading-snug text-slate-900">
                    {card.title}
                  </h4>

                  <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">표면 수치: </span>
                    {card.surfaceFact}
                  </div>

                  <p className="text-xs leading-relaxed text-slate-700">
                    <strong className="text-slate-900">ANT 해석: </strong>
                    {card.structuralContradiction}
                  </p>
                </div>

                <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950">
                  <div className="mb-0.5 font-bold text-amber-800">
                    현장 추가 확인 질문
                  </div>
                  <p className="leading-relaxed">{card.fieldCheckQuestion}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
