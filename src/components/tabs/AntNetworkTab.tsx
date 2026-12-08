import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  HelpCircle,
  Sparkles,
  CheckCircle2,
  EyeOff,
  Compass,
  Link2Off,
  MousePointerClick,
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

/**
 * 탭 1: ANT 네트워크 & 사각지대 맵
 * - SVG 기반 인터랙티브 노드-링크 다이어그램
 *   · 인간 행위자: 원형 / 비인간 행위자: 둥근 사각형
 *   · 강한 연결: 초록 실선(#059669) / 단절: 빨간 점선(#DC2626) + 경고 아이콘 / 약한 연결: 앰버(#D97706)
 *   · 소외된 행위자: 흐린 회색 노드
 * - 우측 사이드 패널: 클릭한 노드/엣지의 ANT 해석 & 현장 사각지대 질문
 * - 하단: 보고서 사각지대(Blind Spot) 진단 카드 3종
 */
export const AntNetworkTab: React.FC<AntNetworkTabProps> = ({ dataset, report }) => {
  const [selected, setSelected] = useState<SelectedItem | null>(null);

  // 대학이나 연도가 바뀔 때 첫 번째 단절 엣지(없으면 첫 번째 경고 노드)를 기본 선택하여 즉시 가치 전달
  useEffect(() => {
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

  const nodeMap = new Map<string, AntNode>(report.antNodes.map((n) => [n.id, n]));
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
        text: '#64748B',
        subText: '#94A3B8',
        opacity: 0.78,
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
        width: 2.8,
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
                노드 또는 단절된 연결선을 클릭하면 우측 패널에 ANT 해석과 현장 사각지대 질문이 표시됩니다.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1E3A8A]">
              <MousePointerClick className="h-3.5 w-3.5" />
              <span>인터랙티브 클릭 탐색</span>
            </div>
          </div>

          {/* SVG 캔버스 */}
          <div className="relative overflow-x-auto bg-slate-50/60 p-3">
            <svg
              viewBox="0 0 920 520"
              className="mx-auto h-auto w-full min-w-[680px] select-none"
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
              </defs>

              <rect width="920" height="520" fill="url(#ant-grid)" rx="12" />

              {/* 1) 엣지(연결선) 레이어 */}
              {report.antEdges.map((edge) => {
                const source = nodeMap.get(edge.source);
                const target = nodeMap.get(edge.target);
                if (!source || !target) return null;

                const style = getEdgeStyle(edge);
                const isSelected =
                  selected?.kind === 'edge' && selected.item.id === edge.id;

                // 양 끝 노드 경계에서 살짝 띄워 화살표가 깔끔하게 보이도록 보정
                const dx = target.x - source.x;
                const dy = target.y - source.y;
                const dist = Math.hypot(dx, dy) || 1;
                const offsetStart = 46;
                const offsetEnd = 52;
                const x1 = source.x + (dx / dist) * offsetStart;
                const y1 = source.y + (dy / dist) * offsetStart;
                const x2 = target.x - (dx / dist) * offsetEnd;
                const y2 = target.y - (dy / dist) * offsetEnd;

                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;

                const markerId =
                  edge.status === 'broken'
                    ? 'url(#arrow-broken)'
                    : edge.status === 'weak'
                    ? 'url(#arrow-weak)'
                    : 'url(#arrow-strong)';

                return (
                  <g
                    key={edge.id}
                    onClick={() => setSelected({ kind: 'edge', item: edge })}
                    className="cursor-pointer transition-opacity hover:opacity-100"
                  >
                    {/* 클릭 영역 확대용 투명 히트라인 */}
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="transparent"
                      strokeWidth={18}
                    />
                    {/* 실제 연결선 */}
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isSelected ? '#1E3A8A' : style.stroke}
                      strokeWidth={isSelected ? 3.8 : style.width}
                      strokeDasharray={style.dash}
                      markerEnd={markerId}
                    />

                    {/* 중앙 라벨 배지 (+ 단절 시 경고 아이콘) */}
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-54}
                        y={-13}
                        width={108}
                        height={24}
                        rx={12}
                        fill={isSelected ? '#1E3A8A' : style.badgeBg}
                        stroke={isSelected ? '#1E3A8A' : style.badgeBorder}
                        strokeWidth={isSelected ? 1.8 : 1.1}
                      />
                      {edge.status === 'broken' && (
                        <g transform="translate(-45, -1)">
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
                        x={edge.status === 'broken' ? 6 : 0}
                        y={3}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={isSelected ? '#FFFFFF' : style.badgeText}
                      >
                        {edge.label.length > 12
                          ? `${edge.label.slice(0, 11)}…`
                          : edge.label}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* 2) 노드(인간=원형, 비인간=둥근 사각형) 레이어 */}
              {report.antNodes.map((node) => {
                const isSelected =
                  selected?.kind === 'node' && selected.item.id === node.id;
                const colors = getNodeColors(node, isSelected);

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => setSelected({ kind: 'node', item: node })}
                    className="cursor-pointer"
                    opacity={colors.opacity}
                  >
                    {/* 선택 시 외곽 하이라이트 링 */}
                    {isSelected &&
                      (node.actorType === 'human' ? (
                        <circle
                          r={48}
                          fill="none"
                          stroke="#1E3A8A"
                          strokeWidth={2.5}
                          strokeOpacity={0.35}
                        />
                      ) : (
                        <rect
                          x={-68}
                          y={-38}
                          width={136}
                          height={76}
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
                        r={42}
                        fill={colors.fill}
                        stroke={colors.stroke}
                        strokeWidth={isSelected ? 3 : 2.2}
                        strokeDasharray={colors.dash}
                      />
                    ) : (
                      <rect
                        x={-62}
                        y={-32}
                        width={124}
                        height={64}
                        rx={14}
                        fill={colors.fill}
                        stroke={colors.stroke}
                        strokeWidth={isSelected ? 3 : 2.2}
                        strokeDasharray={colors.dash}
                      />
                    )}

                    {/* 유형 소형 태그 */}
                    <text
                      y={-14}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="600"
                      fill="#64748B"
                    >
                      {node.actorType === 'human' ? '인간 행위자' : '비인간 행위자'}
                    </text>

                    {/* 행위자 명칭 */}
                    <text
                      y={3}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="800"
                      fill={colors.text}
                    >
                      {node.label}
                    </text>

                    {/* 핵심 요약 수치 */}
                    <text
                      y={18}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill={colors.subText}
                    >
                      {node.subLabel}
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
