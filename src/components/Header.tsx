import React from 'react';
import {
  FileUp,
  KeyRound,
  Network,
  TrendingUp,
  FileText,
  ShieldAlert,
  SlidersHorizontal,
  Building2,
  Calendar,
  CheckCircle2,
  Database,
  Trash2,
  Loader2,
} from 'lucide-react';
import { ActiveTab, UniversityDataset } from '../types/libant';
import { BOTTLENECK_META } from '../utils/antEngine';

interface HeaderProps {
  datasets: UniversityDataset[];
  activeDataset: UniversityDataset;
  selectedYear: number;
  activeTab: ActiveTab;
  hasApiKey: boolean;
  firebaseStatus: 'idle' | 'syncing' | 'connected' | 'error';
  firebaseMessage?: string;
  onSelectDataset: (datasetId: string) => void;
  onSelectYear: (year: number) => void;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenUploadModal: () => void;
  onOpenApiModal: () => void;
  onDeleteDataset: (datasetId: string) => void;
}

/** 5개 메인 탭 메타데이터 */
const NAV_TABS: Array<{
  id: ActiveTab;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'network',
    label: '1. ANT 네트워크 & 사각지대 맵',
    shortDesc: '행위자 단절·소외 시각화',
    icon: Network,
  },
  {
    id: 'trends',
    label: '2. 연도별 추이 비교',
    shortDesc: '다년도 달성률·변화 추적',
    icon: TrendingUp,
  },
  {
    id: 'report',
    label: '3. 본부 설득 1페이지 보고서',
    shortDesc: '결재안·3분 스피치·A4 인쇄',
    icon: FileText,
  },
  {
    id: 'rebuttal',
    label: '4. 본부 반박 & 대응 스크립트',
    shortDesc: '예상 반박 5선·법령 근거',
    icon: ShieldAlert,
  },
  {
    id: 'simulator',
    label: '5. 맞춤형 자원 투입 시뮬레이터',
    shortDesc: '예산·인력·이용·시설 예측',
    icon: SlidersHorizontal,
  },
];

/**
 * 상단 통합 헤더 및 5개 탭 네비게이션 컴포넌트
 * - 신뢰감 있는 네이비(#1E3A8A) 기반 컨설팅 대시보드 헤더
 * - 데모 대학 전환, 연도 선택, PDF 업로드(다년도), API 설정 버튼 배치
 */
export const Header: React.FC<HeaderProps> = ({
  datasets,
  activeDataset,
  selectedYear,
  activeTab,
  hasApiKey,
  firebaseStatus,
  firebaseMessage,
  onSelectDataset,
  onSelectYear,
  onSelectTab,
  onOpenUploadModal,
  onOpenApiModal,
  onDeleteDataset,
}) => {
  const bottleneckMeta = BOTTLENECK_META[activeDataset.primaryBottleneck];

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white shadow-sm">
      {/* 최상단 브랜드 & 컨트롤 바 */}
      <div className="bg-[#1E3A8A] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* 브랜드 타이틀 */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <Network className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight">LibANT</h1>
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-blue-100">
                  전략 컨설팅 스튜디오
                </span>
              </div>
              <p className="text-xs text-blue-200">
                행위자-네트워크 이론(ANT) 기반 대학도서관 평가 진단 · 본부 설득 전략
              </p>
            </div>
          </div>

          {/* 우측 컨트롤 버튼 그룹 */}
          <div className="flex flex-wrap items-center gap-2">
            {/* 데모 대학 및 업로드 대학 전환 선택기 */}
            <div className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 ring-1 ring-white/20">
              <Building2 className="h-4 w-4 text-blue-200" />
              <select
                aria-label="분석 대상 대학 선택"
                value={activeDataset.id}
                onChange={(e) => onSelectDataset(e.target.value)}
                className="bg-transparent text-xs font-medium text-white outline-none sm:text-sm [&>option]:text-slate-900"
              >
                {datasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.universityName}
                  </option>
                ))}
              </select>
            </div>

            {/* 연도 선택기 */}
            <div className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 ring-1 ring-white/20">
              <Calendar className="h-4 w-4 text-blue-200" />
              <select
                aria-label="평가 연도 선택"
                value={selectedYear}
                onChange={(e) => onSelectYear(Number(e.target.value))}
                className="bg-transparent text-xs font-medium text-white outline-none sm:text-sm [&>option]:text-slate-900"
              >
                {activeDataset.reports.map((rep) => (
                  <option key={rep.year} value={rep.year}>
                    {rep.year}년 평가
                  </option>
                ))}
              </select>
            </div>

            {/* PDF 업로드 / 수치 직접 입력 버튼 */}
            <button
              type="button"
              onClick={onOpenUploadModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 sm:text-sm"
            >
              <FileUp className="h-4 w-4" />
              <span>PDF 업로드 · 수치 입력</span>
            </button>

            {/* Gemini API 설정 버튼 */}
            <button
              type="button"
              onClick={onOpenApiModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/25 transition hover:bg-white/20 sm:text-sm"
            >
              {hasApiKey ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              ) : (
                <KeyRound className="h-4 w-4 text-amber-300" />
              )}
              <span>{hasApiKey ? 'API 키 연결됨' : 'API 설정'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 현재 진단 컨텍스트 요약 바 */}
      <div className="border-b border-slate-100 bg-slate-50/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-800">
              {activeDataset.universityName}
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-slate-600">{activeDataset.universityType}</span>
            {activeDataset.source !== 'demo' && (
              <button
                type="button"
                onClick={() => onDeleteDataset(activeDataset.id)}
                title="저장된 대학 데이터 삭제"
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50"
              >
                <Trash2 className="h-3 w-3" />
                <span>삭제</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Firebase Firestore 동기화 상태 배지 */}
            <span
              title={firebaseMessage || 'Firebase Firestore 연동 상태'}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                firebaseStatus === 'connected'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : firebaseStatus === 'syncing'
                  ? 'border-blue-200 bg-blue-50 text-[#1E3A8A]'
                  : firebaseStatus === 'error'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              {firebaseStatus === 'syncing' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Database className="h-3 w-3" />
              )}
              <span>
                {firebaseStatus === 'connected' && 'Firestore 연결됨'}
                {firebaseStatus === 'syncing' && 'DB 동기화 중'}
                {firebaseStatus === 'error' && 'Firestore 확인 필요'}
                {firebaseStatus === 'idle' && '로컬 모드'}
              </span>
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-500">자동 판별 핵심 병목:</span>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${bottleneckMeta.badgeColor}`}
            >
              {bottleneckMeta.label}
            </span>
            <span className="hidden text-slate-400 md:inline">→</span>
            <span className="hidden text-slate-600 md:inline">
              우선 설득 대상: <strong className="text-slate-800">{bottleneckMeta.targetDepartment}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 5개 메인 탭 바 */}
      <nav aria-label="주요 진단 기능 탭" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex gap-1 overflow-x-auto py-1">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`group flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2.5 text-left transition ${
                  isActive
                    ? 'bg-[#1E3A8A] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    isActive ? 'text-emerald-300' : 'text-slate-400 group-hover:text-slate-700'
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold sm:text-[13px]">{tab.label}</div>
                  <div
                    className={`hidden text-[10px] lg:block ${
                      isActive ? 'text-blue-200' : 'text-slate-400'
                    }`}
                  >
                    {tab.shortDesc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
};
