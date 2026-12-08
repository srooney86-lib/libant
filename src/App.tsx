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
import { isFirebaseConfigured } from './lib/firebase';
import {
  deleteUniversityFromFirestore,
  fetchSavedUniversities,
  saveUniversityToFirestore,
} from './utils/firestoreService';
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
 * - 다중 대학 데이터셋(데모 유형 A/B + Firestore 저장 대학 + 업로드 PDF + 수치 직접 입력) 관리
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

  // Firebase Firestore 동기화 상태
  const [firebaseStatus, setFirebaseStatus] = useState<
    'idle' | 'syncing' | 'connected' | 'error'
  >(isFirebaseConfigured ? 'syncing' : 'idle');
  const [firebaseMessage, setFirebaseMessage] = useState<string>('');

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

  // 초기 진입 시 Firestore에서 저장된 대학 목록 불러오기
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setFirebaseStatus('idle');
      return;
    }

    let isMounted = true;
    const loadFromFirestore = async () => {
      setFirebaseStatus('syncing');
      try {
        const saved = await fetchSavedUniversities();
        if (!isMounted) return;
        if (saved.length > 0) {
          setDatasets([...saved, ...DEMO_UNIVERSITIES]);
          setActiveDatasetId(saved[0].id);
        }
        setFirebaseStatus('connected');
        setFirebaseMessage(
          `Firestore 연결 정상 (저장된 대학 ${saved.length}건)`
        );
      } catch (error) {
        if (!isMounted) return;
        setFirebaseStatus('error');
        setFirebaseMessage(
          error instanceof Error
            ? `Firestore 연결 오류: ${error.message}`
            : 'Firestore 데이터베이스 생성 및 보안 규칙을 확인해 주세요.'
        );
      }
    };

    loadFromFirestore();
    return () => {
      isMounted = false;
    };
  }, []);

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

  /**
   * PDF 분석 또는 수치 직접 입력으로 새 대학 데이터셋이 생성되었을 때
   * 로컬 상태에 즉시 반영하고 Firestore에도 자동 저장합니다.
   */
  const handleDatasetCreated = async (newDataset: UniversityDataset) => {
    setDatasets((prev) => [newDataset, ...prev]);
    setActiveDatasetId(newDataset.id);
    const latestYear =
      newDataset.reports[newDataset.reports.length - 1]?.year ?? 2023;
    setSelectedYear(latestYear);
    setActiveTab('network');

    if (isFirebaseConfigured) {
      setFirebaseStatus('syncing');
      try {
        await saveUniversityToFirestore(newDataset);
        setFirebaseStatus('connected');
        setFirebaseMessage(`"${newDataset.universityName}" Firestore 저장 완료`);
      } catch (error) {
        setFirebaseStatus('error');
        setFirebaseMessage(
          error instanceof Error
            ? `Firestore 저장 실패: ${error.message}`
            : 'Firestore 저장 중 오류가 발생했습니다.'
        );
      }
    }
  };

  /** 사용자가 저장한 대학 데이터셋을 Firestore 및 목록에서 삭제 */
  const handleDeleteDataset = async (datasetId: string) => {
    const target = datasets.find((d) => d.id === datasetId);
    if (!target || target.source === 'demo') return;

    const confirmed = window.confirm(
      `"${target.universityName}" 데이터를 삭제하시겠습니까?`
    );
    if (!confirmed) return;

    const remaining = datasets.filter((d) => d.id !== datasetId);
    setDatasets(remaining);
    setActiveDatasetId(remaining[0]?.id ?? DEMO_UNIVERSITIES[0].id);

    if (isFirebaseConfigured) {
      setFirebaseStatus('syncing');
      try {
        await deleteUniversityFromFirestore(datasetId);
        setFirebaseStatus('connected');
        setFirebaseMessage(`"${target.universityName}" 삭제 완료`);
      } catch (error) {
        setFirebaseStatus('error');
        setFirebaseMessage(
          error instanceof Error
            ? `Firestore 삭제 실패: ${error.message}`
            : 'Firestore 삭제 중 오류가 발생했습니다.'
        );
      }
    }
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
        firebaseStatus={firebaseStatus}
        firebaseMessage={firebaseMessage}
        onSelectDataset={setActiveDatasetId}
        onSelectYear={setSelectedYear}
        onSelectTab={setActiveTab}
        onOpenUploadModal={() => setIsUploadModalOpen(true)}
        onOpenApiModal={() => setIsApiModalOpen(true)}
        onDeleteDataset={handleDeleteDataset}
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
