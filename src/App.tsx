import React, { useEffect, useMemo, useState } from 'react';
import {
  ActiveTab,
  SimulatorConfig,
  UniversityDataset,
} from './types/libant';
import { DEMO_UNIVERSITIES } from './data/demoUniversities';
import {
  BOTTLENECK_META,
  computeSimulationOutput,
} from './utils/antEngine';
import { GEMINI_API_KEY_STORAGE } from './utils/pdfGeminiService';
import { Header } from './components/Header';
import { ApiKeyModal } from './components/ApiKeyModal';
import { UploadDataModal } from './components/UploadDataModal';
import { AntNetworkTab } from './components/tabs/AntNetworkTab';
import { TrendsComparisonTab } from './components/tabs/TrendsComparisonTab';
import { PersuasionReportTab } from './components/tabs/PersuasionReportTab';
import { RebuttalScriptTab } from './components/tabs/RebuttalScriptTab';
import { ResourceSimulatorTab } from './components/tabs/ResourceSimulatorTab';

/**
 * LibANT 메인 애플리케이션 루트 컴포넌트
 * - 다중 대학 데이터셋(데모 유형 A/B + 업로드 PDF + 수치 직접 입력) 관리
 * - 핵심 병목 유형에 따라 시뮬레이터 모드, 1페이지 보고서, 반박 스크립트를 동적으로 동기화
 */
export const App: React.FC = () => {
  const [datasets, setDatasets] = useState<UniversityDataset[]>(DEMO_UNIVERSITIES);
  const [activeDatasetId, setActiveDatasetId] = useState<string>(
    DEMO_UNIVERSITIES[0].id
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    DEMO_UNIVERSITIES[0].reports[DEMO_UNIVERSITIES[0].reports.length - 1].year
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('network');

  // 모달 및 API 키 상태
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isApiModalOpen, setIsApiModalOpen] = useState(false);
  const [apiKey, setApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(GEMINI_API_KEY_STORAGE) ?? '';
    } catch {
      return '';
    }
  });

  // 시뮬레이터 상태 (탭 5와 탭 3 실시간 연동)
  const [simulatorConfig, setSimulatorConfig] = useState<SimulatorConfig>({
    mode: BOTTLENECK_META[DEMO_UNIVERSITIES[0].primaryBottleneck].defaultSimulatorMode,
    budgetIncreasePercent: 35,
    staffAdditions: 4,
    usageProgramBoost: 50,
    facilityExtraInvestmentMillion: 400,
  });

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) ?? datasets[0],
    [datasets, activeDatasetId]
  );

  // 선택된 연도 보고서 및 직전 연도 보고서 계산
  const sortedReports = useMemo(
    () => [...activeDataset.reports].sort((a, b) => a.year - b.year),
    [activeDataset]
  );

  const currentReportIndex = useMemo(() => {
    const idx = sortedReports.findIndex((r) => r.year === selectedYear);
    return idx >= 0 ? idx : sortedReports.length - 1;
  }, [sortedReports, selectedYear]);

  const currentReport = sortedReports[currentReportIndex] ?? sortedReports[0];
  const previousReport =
    currentReportIndex > 0 ? sortedReports[currentReportIndex - 1] : null;

  // 대학 변경 시 최신 연도 및 병목 맞춤형 시뮬레이터 모드로 자동 전환
  useEffect(() => {
    const latest = sortedReports[sortedReports.length - 1];
    if (latest) {
      setSelectedYear(latest.year);
    }
    const autoMode =
      BOTTLENECK_META[activeDataset.primaryBottleneck].defaultSimulatorMode;
    setSimulatorConfig((prev) => ({
      ...prev,
      mode: autoMode,
    }));
  }, [activeDataset.id, activeDataset.primaryBottleneck, sortedReports]);

  // 실시간 시뮬레이션 출력 계산 (탭 5 & 탭 3 공유)
  const simulationOutput = useMemo(
    () => computeSimulationOutput(currentReport.metrics, simulatorConfig),
    [currentReport.metrics, simulatorConfig]
  );

  /** PDF 분석 또는 수치 직접 입력으로 새 대학 데이터셋이 생성되었을 때 등록 및 즉시 전환 */
  const handleDatasetCreated = (newDataset: UniversityDataset) => {
    setDatasets((prev) => [newDataset, ...prev]);
    setActiveDatasetId(newDataset.id);
    const latestYear =
      newDataset.reports[newDataset.reports.length - 1]?.year ?? 2023;
    setSelectedYear(latestYear);
    setActiveTab('network');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* 상단 고정 헤더 및 5개 탭 네비게이션 */}
      <Header
        datasets={datasets}
        activeDataset={activeDataset}
        selectedYear={currentReport.year}
        activeTab={activeTab}
        hasApiKey={Boolean(apiKey.trim())}
        onSelectDataset={setActiveDatasetId}
        onSelectYear={setSelectedYear}
        onSelectTab={setActiveTab}
        onOpenUploadModal={() => setIsUploadModalOpen(true)}
        onOpenApiModal={() => setIsApiModalOpen(true)}
      />

      {/* 메인 컨텐츠 컨테이너 */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'network' && (
          <AntNetworkTab dataset={activeDataset} report={currentReport} />
        )}

        {activeTab === 'trends' && (
          <TrendsComparisonTab
            dataset={activeDataset}
            selectedYear={currentReport.year}
          />
        )}

        {activeTab === 'report' && (
          <PersuasionReportTab
            dataset={activeDataset}
            currentReport={currentReport}
            previousReport={previousReport}
            simulationOutput={simulationOutput}
            onJumpToSimulator={() => setActiveTab('simulator')}
          />
        )}

        {activeTab === 'rebuttal' && (
          <RebuttalScriptTab dataset={activeDataset} report={currentReport} />
        )}

        {activeTab === 'simulator' && (
          <ResourceSimulatorTab
            dataset={activeDataset}
            report={currentReport}
            config={simulatorConfig}
            output={simulationOutput}
            onChangeConfig={setSimulatorConfig}
            onJumpToReport={() => setActiveTab('report')}
          />
        )}
      </main>

      {/* 하단 푸터 (인쇄 시 숨김) */}
      <footer className="no-print mt-10 border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4">
          <strong className="text-slate-700">LibANT</strong> · 행위자-네트워크 이론(ANT) 기반
          대학도서관 평가 진단 및 본부 설득 전략 스튜디오 · 모든 데모 데이터는 익명 처리되었습니다.
        </div>
      </footer>

      {/* PDF 업로드 및 수치 직접 입력 모달 */}
      <UploadDataModal
        isOpen={isUploadModalOpen}
        apiKey={apiKey}
        onClose={() => setIsUploadModalOpen(false)}
        onOpenApiModal={() => {
          setIsUploadModalOpen(false);
          setIsApiModalOpen(true);
        }}
        onDatasetCreated={handleDatasetCreated}
      />

      {/* Gemini API 키 설정 모달 */}
      <ApiKeyModal
        isOpen={isApiModalOpen}
        onClose={() => setIsApiModalOpen(false)}
        onApiKeyChange={setApiKey}
      />
    </div>
  );
};

export default App;
