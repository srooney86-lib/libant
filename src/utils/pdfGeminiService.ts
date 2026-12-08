import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  BottleneckCategory,
  ReportData,
  UniversityDataset,
} from '../types/libant';
import {
  buildDefaultRebuttals,
  buildReportFromMetrics,
  detectBottlenecks,
} from './antEngine';

/**
 * Vite 번들 환경에서 pdfjs-dist 워커 경로를 안전하게 바인딩합니다.
 */
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** localStorage에 저장되는 Gemini API 키 식별자 */
export const GEMINI_API_KEY_STORAGE = 'libant_gemini_api_key';

/**
 * 업로드된 단일 PDF 파일에서 전체 페이지의 텍스트를 추출합니다.
 *
 * @param file 사용자가 업로드한 PDF File 객체
 * @returns 페이지 구분자가 포함된 추출 텍스트
 */
export async function extractTextFromPdf(file: File): Promise<string> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    const maxPages = Math.min(pdf.numPages, 60); // 과도한 토큰 방지 (최대 60페이지)
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean);
      pageTexts.push(`[Page ${pageNum}]\n${strings.join(' ')}`);
    }

    const fullText = pageTexts.join('\n\n').trim();
    if (!fullText) {
      throw new Error(
        `"${file.name}" 파일에서 텍스트를 추출하지 못했습니다. 스캔 이미지형 PDF인 경우 OCR 처리 후 업로드하거나 '수치 직접 입력' 탭을 이용해 주세요.`
      );
    }
    return fullText;
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`PDF 텍스트 추출 실패 (${file.name}): ${error.message}`);
    }
    throw new Error(`PDF 텍스트 추출 중 알 수 없는 오류가 발생했습니다 (${file.name}).`);
  }
}

/**
 * 추출된 1개 이상의 PDF 보고서 텍스트를 Gemini API(`gemini-2.5-flash`)로 전송하여
 * LibANT 표준 `UniversityDataset` JSON으로 변환합니다.
 *
 * @param extractedFiles 파일명과 추출 텍스트 쌍 배열
 * @param apiKey 사용자가 설정한 Gemini API 키
 * @param customUnivName 사용자가 입력한 대학명 (비어 있으면 PDF에서 자동 추출)
 */
export async function analyzePdfReportsWithGemini(params: {
  extractedFiles: Array<{ fileName: string; text: string }>;
  apiKey: string;
  customUnivName?: string;
  onProgress?: (message: string) => void;
}): Promise<UniversityDataset> {
  const { extractedFiles, apiKey, customUnivName, onProgress } = params;

  if (!apiKey.trim()) {
    throw new Error(
      'Gemini API 키가 설정되지 않았습니다. 상단 헤더의 [API 설정] 버튼에서 API 키를 먼저 저장해 주세요.'
    );
  }

  // 각 파일당 최대 28,000자로 안전하게 트리밍하여 컨텍스트 안정성 확보
  const combinedSource = extractedFiles
    .map(
      (f, idx) =>
        `=== 파일 ${idx + 1}: ${f.fileName} ===\n${f.text.slice(0, 28000)}`
    )
    .join('\n\n');

  const systemPrompt = `당신은 한국 대학도서관 평가 전문가이자 행위자-네트워크 이론(ANT, Actor-Network Theory) 기반 전략 컨설턴트입니다.
사용자가 업로드한 1개 또는 다년도(2개 이상) 대학도서관 자체진단/평가 보고서 텍스트를 정밀 분석하여, 반드시 아래의 JSON 스키마로만 응답하세요.

[핵심 분석 지침]
1. 다년도 파일이면 각 연도를 별도의 reports 배열 항목으로 생성하고 연도 오름차순으로 정렬하세요.
2. 연도마다 지표 번호나 배점이 달라도 indicatorName은 표준화된 지표명(예: "재학생 1인당 자료구입비", "재학생 1인당 연간 증가 책 수", "재학생 1,000명당 직원 수", "정규직 사서 비율", "재학생 1인당 대출 책 수", "이용자 교육 참가율", "1인당 최근 3년 환경개선 투자비", "관장 주요 위원회 참여 및 거버넌스")으로 통일하고 achievementRate(0~100%)를 계산하세요.
3. primaryBottleneck과 secondaryBottleneck은 "budget" | "staff" | "usage" | "facility" | "governance" 중 가장 취약한 영역으로 판별하세요.
4. 보고서에 직접 드러나지 않은 '행위자 간의 단절', '소외된 행위자', '구조적 모순(사각지대)'을 ANT 관점에서 날카롭게 도출해 blindSpots(3개)과 antNodes/antEdges에 반영하세요.
5. antNodes의 좌표(x, y)는 반드시 viewBox 920x520 안에 겹치지 않게 배치하세요.
   표준 노드 ID 10개 권장: hq(115,95), director(315,95), opp(525,95), rinfo(760,95), budget(115,265), librarian(315,265), collection(525,265), undergrad(760,265), space(315,430), grad(760,430).
6. rebuttals는 진단된 핵심 병목에 맞춰 대학본부가 제기할 예상 반박 5가지와 대응 멘트, 법령·평가편람 근거 뱃지를 구체적으로 작성하세요.
7. 누락된 정량 수치가 있다면 문맥을 바탕으로 합리적 추정치를 숫자로 채우고, 모든 텍스트는 자연스러운 한국어로 작성하세요.

[반환 JSON 스키마]
{
  "universityName": "string (대학명 또는 익명 명칭)",
  "universityType": "string (대학 규모 및 핵심 병목 요약)",
  "primaryBottleneck": "budget | staff | usage | facility | governance",
  "secondaryBottleneck": "budget | staff | usage | facility | governance",
  "reports": [
    {
      "year": 2023,
      "label": "2023년 자체진단 보고서",
      "totalScore": 78.5,
      "maxTotalScore": 100,
      "overallRate": 78.5,
      "domains": [
        { "category": "governance|budget|staff|usage|facility", "domainName": "string", "achievementRate": 80, "groupAverageRate": 75 }
      ],
      "indicators": [
        { "indicatorName": "string", "originalCode": "string", "category": "governance|budget|staff|usage|facility", "earnedScore": 10, "maxScore": 15, "achievementRate": 66.7, "rawValue": "string", "benchmark": "string" }
      ],
      "metrics": {
        "enrolledStudents": 10000,
        "totalUniversityBudget": 100000,
        "materialsBudget": 950,
        "materialsBudgetPerStudent": 95000,
        "materialsBudgetRatio": 0.95,
        "annualAddedBooksPerStudent": 1.65,
        "totalStaff": 22,
        "fullTimeLibrarians": 16,
        "staffPer1000Students": 2.2,
        "fullTimeLibrarianRatio": 72.7,
        "educationParticipationRate": 24.0,
        "educationSessionsPerYear": 40,
        "loansPerStudent": 5.2,
        "fullTextDownloadsPerStudent": 36.0,
        "facilityInvestment3Yr": 600,
        "facilityInvestmentPerStudent": 60000,
        "spaceSatisfactionScore": 3.9,
        "directorCommitteeCount": 3
      },
      "antNodes": [
        { "id": "hq", "label": "대학본부", "subLabel": "string", "actorType": "human|nonhuman", "status": "active|warning|marginalized", "x": 115, "y": 95, "antInterpretation": "string", "blindSpotQuestions": ["string"], "relatedMetricSummary": "string" }
      ],
      "antEdges": [
        { "id": "e1", "source": "hq", "target": "budget", "status": "strong|broken|weak", "label": "string", "antInterpretation": "string", "blindSpotQuestions": ["string"], "persuasionPoint": "string" }
      ],
      "blindSpots": [
        { "id": "bs1", "title": "string", "severity": "critical|warning|info", "surfaceFact": "string", "structuralContradiction": "string", "fieldCheckQuestion": "string", "category": "budget|staff|usage|facility|governance" }
      ],
      "rebuttals": [
        { "id": "r1", "category": "budget|staff|usage|facility|governance", "objection": "string", "antReframing": "string", "responseScript": "string", "legalBadges": ["string"] }
      ],
      "strengthenedConnections": ["string"],
      "newlyBrokenConnections": ["string"],
      "summaryNote": "string"
    }
  ]
}`;

  const requestPayload = JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `${systemPrompt}\n\n${
              customUnivName ? `[사용자 지정 대학명]: ${customUnivName}\n\n` : ''
            }[업로드된 대학도서관 평가 보고서 원문]\n${combinedSource}`,
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.25,
    },
  });

  // 1) 현재 API 키에서 실제로 사용 가능한 최신 Gemini 모델 목록을 우선 조회 (404 모델 종료 방지)
  let dynamicModels: string[] = [];
  try {
    const listRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey.trim()
      )}`
    );
    if (listRes.ok) {
      const listJson = (await listRes.json()) as {
        models?: Array<{
          name?: string;
          supportedGenerationMethods?: string[];
        }>;
      };
      const usable = (listJson.models ?? [])
        .filter(
          (m) =>
            m.name &&
            m.supportedGenerationMethods?.includes('generateContent') &&
            m.name.includes('gemini') &&
            !m.name.includes('embedding') &&
            !m.name.includes('tts') &&
            !m.name.includes('image')
        )
        .map((m) => (m.name ?? '').replace(/^models\//, ''));

      // flash 계열 최신 버전 우선 정렬
      dynamicModels = usable
        .filter((n) => n.includes('flash'))
        .sort((a, b) => b.localeCompare(a))
        .slice(0, 4);
    }
  } catch {
    // 모델 목록 조회 실패 시 기본 후보 목록 사용
  }

  // API가 직접 안내한 최신 모델(gemini-3.8-flash, gemini-3.5-flash-lite) + 동적 조회 모델 결합
  const candidateModels = Array.from(
    new Set([
      ...dynamicModels,
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
    ])
  );

  let response: Response | null = null;
  let lastErrorText = '';
  let lastStatus = 0;

  for (let attempt = 0; attempt < candidateModels.length; attempt += 1) {
    const modelName = candidateModels[attempt];
    if (attempt > 0) {
      const waitMs = lastStatus === 404 ? 200 : 2000;
      onProgress?.(
        `사용 가능한 모델(${modelName})로 자동 전환하여 분석 중입니다 (${attempt + 1}/${candidateModels.length})...`
      );
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    } else {
      onProgress?.(`${modelName} 모델로 PDF 보고서 분석 중...`);
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
      apiKey.trim()
    )}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: requestPayload,
    });

    if (res.ok) {
      response = res;
      break;
    }

    lastStatus = res.status;
    lastErrorText = await res.text().catch(() => '');

    // 인증/잘못된 요청(400/403)은 재시도하지 않고 즉시 중단
    if (res.status === 400 || res.status === 403) {
      throw new Error(
        `Gemini API 인증 또는 요청 오류 (HTTP ${res.status}). API 키가 올바른지 확인해 주세요.`
      );
    }

    // 503/429/500/404 외의 오류인 경우 루프 종료
    if (
      res.status !== 503 &&
      res.status !== 429 &&
      res.status !== 500 &&
      res.status !== 404
    ) {
      break;
    }
  }

  if (!response) {
    if (lastStatus === 503) {
      throw new Error(
        '현재 Google Gemini API 서버에 일시적으로 요청이 몰려 지연되고 있습니다(503). 잠시 후 다시 [PDF 분석] 버튼을 눌러주시거나, [수치 직접 입력] 탭을 이용해 주세요.'
      );
    }
    throw new Error(
      `Gemini API 호출 실패 (HTTP ${lastStatus}): ${lastErrorText.slice(0, 200)}`
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJsonText) {
    throw new Error('Gemini API로부터 유효한 JSON 응답을 받지 못했습니다.');
  }

  let parsed: Partial<UniversityDataset>;
  try {
    parsed = JSON.parse(rawJsonText) as Partial<UniversityDataset>;
  } catch {
    throw new Error('Gemini API 응답 JSON 파싱에 실패했습니다. 다시 시도해 주세요.');
  }

  // 방어적 정규화: 누락된 필드가 있더라도 UI가 깨지지 않도록 보완
  const validCategories: BottleneckCategory[] = [
    'budget',
    'staff',
    'usage',
    'facility',
    'governance',
  ];

  const normalizedReports: ReportData[] = (parsed.reports ?? [])
    .map((rep, index) => {
      const year = typeof rep.year === 'number' && rep.year > 1990 ? rep.year : 2023 + index;
      const fallback = buildReportFromMetrics({
        year,
        metrics: {
          enrolledStudents: Number(rep.metrics?.enrolledStudents) || 10000,
          totalUniversityBudget: Number(rep.metrics?.totalUniversityBudget) || 100000,
          materialsBudget: Number(rep.metrics?.materialsBudget) || 900,
          materialsBudgetPerStudent: Number(rep.metrics?.materialsBudgetPerStudent) || 90000,
          materialsBudgetRatio: Number(rep.metrics?.materialsBudgetRatio) || 0.9,
          annualAddedBooksPerStudent: Number(rep.metrics?.annualAddedBooksPerStudent) || 1.7,
          totalStaff: Number(rep.metrics?.totalStaff) || 22,
          fullTimeLibrarians: Number(rep.metrics?.fullTimeLibrarians) || 15,
          staffPer1000Students: Number(rep.metrics?.staffPer1000Students) || 2.1,
          fullTimeLibrarianRatio: Number(rep.metrics?.fullTimeLibrarianRatio) || 68,
          educationParticipationRate: Number(rep.metrics?.educationParticipationRate) || 22,
          educationSessionsPerYear: Number(rep.metrics?.educationSessionsPerYear) || 35,
          loansPerStudent: Number(rep.metrics?.loansPerStudent) || 5.1,
          fullTextDownloadsPerStudent: Number(rep.metrics?.fullTextDownloadsPerStudent) || 35,
          facilityInvestment3Yr: Number(rep.metrics?.facilityInvestment3Yr) || 550,
          facilityInvestmentPerStudent: Number(rep.metrics?.facilityInvestmentPerStudent) || 55000,
          spaceSatisfactionScore: Number(rep.metrics?.spaceSatisfactionScore) || 3.8,
          directorCommitteeCount: Number(rep.metrics?.directorCommitteeCount) || 3,
        },
        universityName: customUnivName || parsed.universityName || '업로드 대학도서관',
      });

      const domains = rep.domains && rep.domains.length >= 3 ? rep.domains : fallback.domains;
      const { primary } = detectBottlenecks(domains, fallback.metrics);

      return {
        ...fallback,
        ...rep,
        year,
        label: rep.label || `${year}년 평가 보고서`,
        domains,
        indicators:
          rep.indicators && rep.indicators.length > 0 ? rep.indicators : fallback.indicators,
        metrics: fallback.metrics,
        antNodes: rep.antNodes && rep.antNodes.length >= 5 ? rep.antNodes : fallback.antNodes,
        antEdges: rep.antEdges && rep.antEdges.length >= 4 ? rep.antEdges : fallback.antEdges,
        blindSpots:
          rep.blindSpots && rep.blindSpots.length >= 1 ? rep.blindSpots : fallback.blindSpots,
        rebuttals:
          rep.rebuttals && rep.rebuttals.length >= 3
            ? rep.rebuttals
            : buildDefaultRebuttals(primary, fallback.metrics),
        strengthenedConnections:
          rep.strengthenedConnections && rep.strengthenedConnections.length > 0
            ? rep.strengthenedConnections
            : fallback.strengthenedConnections,
        newlyBrokenConnections:
          rep.newlyBrokenConnections && rep.newlyBrokenConnections.length > 0
            ? rep.newlyBrokenConnections
            : fallback.newlyBrokenConnections,
      };
    })
    .sort((a, b) => a.year - b.year);

  if (normalizedReports.length === 0) {
    throw new Error('보고서에서 연도별 평가 데이터를 추출하지 못했습니다.');
  }

  const latestReport = normalizedReports[normalizedReports.length - 1];
  const autoDetected = detectBottlenecks(latestReport.domains, latestReport.metrics);

  const primaryBottleneck = validCategories.includes(
    parsed.primaryBottleneck as BottleneckCategory
  )
    ? (parsed.primaryBottleneck as BottleneckCategory)
    : autoDetected.primary;

  const secondaryBottleneck = validCategories.includes(
    parsed.secondaryBottleneck as BottleneckCategory
  )
    ? (parsed.secondaryBottleneck as BottleneckCategory)
    : autoDetected.secondary;

  return {
    id: `pdf-${Date.now()}`,
    universityName:
      customUnivName?.trim() || parsed.universityName?.trim() || '분석 대상 대학도서관',
    universityType: parsed.universityType?.trim() || 'PDF 자체진단 보고서 분석 결과',
    primaryBottleneck,
    secondaryBottleneck,
    reports: normalizedReports,
    source: 'pdf',
  };
}
