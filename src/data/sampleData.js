// 동물생명융합학부 연구 아카이브 & 콘텐츠 아이디어 샘플 데이터
// (추후 Firebase나 외부 DB를 연결하기 전까지 화면 확인용으로 사용합니다.)

export const RESEARCH_CATEGORIES = [
  '전체',
  '대체사료',
  '단백질 가수분해물',
  '육질·저장안정성',
  '반추위·환경영양',
]

export const initialResearchArchive = [
  {
    id: 'res-01',
    title: '동애등에(Hermetia illucens) 유충 분말의 단위동물 대체사료 이용 가능성 및 소화율 평가',
    summary:
      '수입 어분 및 대두박 의존도를 낮추기 위해 동애등에 유충 분말을 단계별(5%, 10%, 15%)로 급여했을 때의 성장 성적, 아미노산 회장 소화율 및 장 융모 발달 효과를 분석한 연구입니다.',
    category: '대체사료',
    year: 2025,
    authors: '김현욱 외 (경상국립대 동물생명융합학부)',
    journal: 'Journal of Animal Science and Biotechnology',
    tags: ['대체사료', '곤충단백질', '동애등에', '소화율'],
    link: 'https://scholar.google.com/scholar?q=Hermetia+illucens+alternative+feed+digestibility',
  },
  {
    id: 'res-02',
    title: '효소적 단백질 가수분해물의 분자량 분포에 따른 항산화 활성 및 면역 조절 기능 규명',
    summary:
      '축산 부산물 유래 단백질을 Alcalase 및 Flavourzyme으로 가수분해한 뒤 3 kDa 이하 저분자 펩타이드 분획의 DPPH 라디칼 소거능과 대식세포 염증성 사이토카인 억제 효과를 검증했습니다.',
    category: '단백질 가수분해물',
    year: 2025,
    authors: '김현욱, 박지훈, 이수진',
    journal: 'Food Chemistry & Animal Resources',
    tags: ['단백질 가수분해물', '생리활성 펩타이드', '항산화', '축산부산물'],
    link: 'https://pubmed.ncbi.nlm.nih.gov/?term=protein+hydrolysate+antioxidant+peptide',
  },
  {
    id: 'res-03',
    title: '한우 등심의 냉장 숙성 기간 및 포장 조건에 따른 지질 산화와 육질 저장안정성 비교',
    summary:
      '진공포장(VP)과 고산소 가스치환포장(HiOx-MAP) 조건에서 28일간 냉장 저장한 한우 등심의 TBARS, 육색(CIE L*, a*, b*), 보수력 및 전단력 변화를 정밀 추적했습니다.',
    category: '육질·저장안정성',
    year: 2024,
    authors: '김현욱, 정민수',
    journal: 'Meat Science',
    tags: ['육질', '저장안정성', '지질산화', '한우', '가스치환포장'],
    link: 'https://scholar.google.com/scholar?q=Hanwoo+beef+lipid+oxidation+storage+stability+MAP',
  },
  {
    id: 'res-04',
    title: '농식품 부산물 발효사료 첨가가 반추위 메탄 생성 저감 및 휘발성 지방산 조성에 미치는 영향',
    summary:
      '지역 감귤박·맥주박을 유산균으로 발효한 사료를 한우 반추위액에 24시간 배양(In vitro)하여 메탄가스 발생량 감소율과 프로피온산 비율 증가를 확인한 탄소중립 사양 연구입니다.',
    category: '반추위·환경영양',
    year: 2024,
    authors: '김현욱, 최영준',
    journal: 'Animal Feed Science and Technology',
    tags: ['대체사료', '발효사료', '메탄저감', '반추위', '농식품부산물'],
    link: 'https://scholar.google.com/scholar?q=fermented+agro-industrial+byproduct+rumen+methane',
  },
  {
    id: 'res-05',
    title: '식물성 단백질 가수분해물 코팅이 돈육 패티의 냉동-해동 반복 시 단백질 변성 억제에 미치는 효과',
    summary:
      '대두 및 완두 단백질 가수분해물을 천연 동결보호제로 활용하여 돈육 패티의 해동 감량 감소와 근원섬유 단백질 산화 억제 기전을 규명했습니다.',
    category: '단백질 가수분해물',
    year: 2023,
    authors: '김현욱 외',
    journal: 'LWT - Food Science and Technology',
    tags: ['단백질 가수분해물', '저장안정성', '육질', '동결보호제'],
    link: 'https://pubmed.ncbi.nlm.nih.gov/?term=plant+protein+hydrolysate+cryoprotectant+meat',
  },
  {
    id: 'res-06',
    title: '미세조류(Chlorella vulgaris) 급여 육계의 가슴살 지방산 조성 개선 및 저장 중 미생물 안전성 평가',
    summary:
      '사료 내 미세조류 1.5% 첨가 시 오메가-3 지방산 함량 증가와 냉장 저장 14일 차 총균수 및 휘발성 염기태 질소(VBN) 증가 억제 효과를 확인했습니다.',
    category: '육질·저장안정성',
    year: 2023,
    authors: '김현욱, 한서연',
    journal: 'Poultry Science',
    tags: ['대체사료', '미세조류', '육질', '저장안정성', '오메가3'],
    link: 'https://scholar.google.com/scholar?q=Chlorella+vulgaris+broiler+meat+storage+stability',
  },
]

export const IDEA_TYPES = [
  '논문 요약',
  '세미나 노트',
  '산학협력 제안',
  '콘텐츠 아이디어',
]

export const IDEA_STATUSES = ['초고', '검토중', '완료']

export const initialContentIdeas = [
  {
    id: 'idea-01',
    type: '논문 요약',
    status: '완료',
    title: '[핵심 요약] 곤충 단백질(동애등에) 대체사료의 장내 미생물 및 소화율 개선 기전',
    targetAudience: '학부생·대학원 연구실 세미나',
    relatedArchiveTitle: '동애등에(Hermetia illucens) 유충 분말의 단위동물 대체사료 이용 가능성',
    draft: `1. 연구 배경: 어분·대두박 가격 상승에 대응하는 지속가능한 단백질원 확보 필요.\n2. 핵심 방법: 동애등에 유충 분말 5~15% 단계별 급여 후 아미노산 회장 소화율 및 장 융모 길이 측정.\n3. 주요 결과: 10% 수준까지는 성장 성적 저하 없이 유익균 비율 증가 및 면역 지표 개선.\n4. 시사점: 고함량 급여 시 키틴(chitin) 소화 한계를 극복할 효소 병용 전략 필요.`,
    updatedAt: '2026-12-15',
  },
  {
    id: 'idea-02',
    type: '세미나 노트',
    status: '검토중',
    title: '단백질 가수분해물 분자량 분획(3 kDa 이하) 설계 및 항산화 펩타이드 스크리닝 워크플로우',
    targetAudience: '동물생명융합학부 캡스톤디자인 수강생',
    relatedArchiveTitle: '효소적 단백질 가수분해물의 분자량 분포에 따른 항산화 활성 규명',
    draft: `[세미나 핵심 메모]\n- 효소 선택 기준: Alcalase(내부 절단, 소수성 아미노산 노출) vs Flavourzyme(말단 절단, 쓴맛 저감)\n- 한외여과(Ultrafiltration) 10 kDa → 3 kDa 단계별 분리 시 저분자 분획에서 라디칼 소거능 급상승\n- 다음 주 실험실 실습: 가수분해도(DH%) 측정용 OPA 시약 준비 및 표준곡선 작성 확인`,
    updatedAt: '2026-12-17',
  },
  {
    id: 'idea-03',
    type: '산학협력 제안',
    status: '초고',
    title: '[제안 초고] 경남 지역 농식품 부산물 기반 천연 항산화 사료첨가제 및 프리미엄 육류 저장안정성 패키지 개발',
    targetAudience: '지역 축협·사료기업 R&D 담당자',
    relatedArchiveTitle: '농식품 부산물 발효사료 및 한우 등심 저장안정성 연구',
    draft: `■ 제안 목적: 경남권 농식품 가공 부산물(감귤박·단감박 등)을 업사이클링하여 고부가가치 기능성 사료 및 육가공 천연 보존 소재로 전환.\n■ 협력 범위:\n  1) 대학(경상국립대): 효소 가수분해·발효 공정 최적화 및 TBARS/VBN 등 저장안정성 지표 검증\n  2) 참여기업: 시제품 대량 배합 테스트 및 농가 실증 사양 시험\n■ 기대 효과: 사료비 8~12% 절감 및 냉장 유통기한 5일 이상 연장 가능성 검증.`,
    updatedAt: '2026-12-18',
  },
  {
    id: 'idea-04',
    type: '콘텐츠 아이디어',
    status: '초고',
    title: '고교생·신입생을 위한 카드뉴스: "소고기가 냉장고에서 갈변되는 이유와 과학적 보관법"',
    targetAudience: '예비 신입생 및 일반 대중',
    relatedArchiveTitle: '한우 등심의 냉장 숙성 기간 및 포장 조건에 따른 지질 산화 비교',
    draft: `[카드 1] 마트에서 산 빨간 고기, 며칠 뒤 갈색으로 변하는 이유는?\n[카드 2] 범인은 미오글로빈의 산화! (옥시미오글로빈 → 메트미오글로빈)\n[카드 3] 진공포장은 왜 검붉은 색일까? 산소가 차단되어 신선도가 유지되는 원리\n[카드 4] 경상국립대 동물생명융합학부에서는 더 오래, 더 맛있게 보관하는 육질 과학을 연구합니다.`,
    updatedAt: '2026-12-18',
  },
]

// 연구 프로젝트 대분류 5대 체계 (고정)
export const MAJOR_CATEGORIES = [
  '육질분석',
  '대체단백질',
  '펫푸드&케어',
  '초분광(HSI)',
  '기타용역',
]

// 대분류별 추천 중분류 프리셋 (드롭다운에서 쉽게 선택 가능)
export const MIDDLE_PRESETS_BY_MAJOR = {
  육질분석: ['식육 저장안정성·포장공학', '단백질 가수분해물·육가공', '근원섬유·관능특성'],
  대체단백질: ['곤충·미생물 단백질원', '식물성·배양육 단백질', '농식품 부산물 발효사료'],
  '펫푸드&케어': ['반려동물 기능성 사료', '펫푸드 기호성·소화율', '반려동물 장내 미생물·헬스케어'],
  '초분광(HSI)': ['신선도·부패 비파괴 판별', '지방산·마블링 예측 모델', '이물질·미생물 실시간 검출'],
  기타용역: ['산학협력 R&D 용역', '사료·식품 성분분석 용역', '학술 자문·기술이전'],
}

// 연도 선택 드롭다운 목록
export const YEAR_OPTIONS = [2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020]

// 실험실 실적 구분 (특허, 학술대회발표, 논문)
export const ACHIEVEMENT_TYPES = ['특허', '학술대회발표', '논문', '기술이전']

// 대분류 - 중분류 - 소분류(연도 포함) 기반 연구 프로젝트 샘플 데이터
export const initialProjects = [
  {
    id: 'proj-01',
    majorCategory: '대체단백질',
    middleCategory: '곤충·미생물 단백질원',
    minorCategory: '동애등에 유충 분말 단위동물 사료화',
    year: 2025,
    title: '동애등에(Hermetia illucens) 유충 분말 기반 친환경 대체사료 개발',
    description:
      '수입 어분 및 대두박을 대체하기 위해 동애등에 유충 분말의 아미노산 소화율, 장내 미생물 변화 및 경제성을 종합 평가하는 과제입니다.',
    pl: {
      name: '박지훈 (박사과정)',
      email: 'pl.insect@gnu.ac.kr',
    },
    members: [
      { name: '이수진 (석사과정)', email: 'member1@gnu.ac.kr' },
      { name: '정민수 (학부연구생)', email: 'member2@gnu.ac.kr' },
    ],
    literature: [
      {
        id: 'lit-01',
        title: 'Black soldier fly larvae meal as a sustainable protein source in monogastric diets',
        authors: 'Gasco et al.',
        year: 2024,
        summary: '단위동물 사료 내 동애등에 10% 대체 시 성장 저하 없이 장내 유익균 비율이 증가함을 보고한 종설 논문.',
        link: 'https://scholar.google.com/scholar?q=Black+soldier+fly+larvae+meal+monogastric',
      },
      {
        id: 'lit-02',
        title: 'Chitinase supplementation improves amino acid digestibility of insect meal',
        authors: 'Kim et al.',
        year: 2025,
        summary: '키틴 분해 효소 병용 급여 시 고함량(15%) 곤충 사료의 회장 소화율 개선 효과를 검증한 실험 논문.',
        link: 'https://pubmed.ncbi.nlm.nih.gov/?term=chitinase+insect+meal+digestibility',
      },
    ],
    meetings: [
      {
        id: 'meet-01',
        date: '2026-12-12',
        title: '1차 사양시험 배합비 확정 및 소화율 샘플링 프로토콜 점검',
        author: '김현욱 (연구책임자)',
        summary:
          '대조구 및 동애등에 5%, 10%, 15% 처리구 배합비를 확정함. 4주차 회장 내용물 채취 시 산화크롬(Cr2O3) 지시제 분석 일정을 조율함.',
        checklist: [
          { id: 'chk-01', text: '처리구별 사료 원료 발주 및 일반성분(조단백·조지방) 분석 완료', done: true },
          { id: 'chk-02', text: '동물실험윤리위원회(IACUC) 변경 승인서 제출', done: true },
          { id: 'chk-03', text: '4주차 분변·회장 내용물 아미노산 전처리 시약 준비', done: false },
        ],
      },
    ],
    achievements: [
      {
        id: 'ach-01',
        type: '논문',
        title: '동애등에 유충 분말의 단위동물 대체사료 이용 가능성 및 소화율 평가',
        authors: '김현욱, 박지훈, 이수진',
        venue: 'Journal of Animal Science and Biotechnology',
        year: 2025,
        link: 'https://scholar.google.com/scholar?q=Hermetia+illucens+alternative+feed+digestibility',
      },
      {
        id: 'ach-02',
        type: '학술대회발표',
        title: '키틴 분해 효소 첨가가 동애등에 급여 육계의 장내 미생물 균총에 미치는 영향',
        authors: '박지훈, 정민수, 김현욱',
        venue: '2025 한국축산학회 종합심포지엄 (구두발표)',
        year: 2025,
        link: '',
      },
      {
        id: 'ach-03',
        type: '특허',
        title: '곤충 단백질 가수분해물을 포함하는 친환경 단위동물 사료첨가제 조성물',
        authors: '김현욱, 박지훈 (경상국립대학교 산학협력단)',
        venue: '특허출원 10-2025-0041289',
        year: 2025,
        link: '',
      },
    ],
    notifications: [
      {
        id: 'noti-01',
        date: '2026-12-12',
        message: '회의 결과(1차 사양시험 배합비 확정) 및 체크리스트 3건이 등록되었습니다.',
        recipients: ['khw1097@gmail.com', 'pl.insect@gnu.ac.kr', 'member1@gnu.ac.kr', 'member2@gnu.ac.kr'],
      },
    ],
  },
  {
    id: 'proj-02',
    majorCategory: '육질분석',
    middleCategory: '단백질 가수분해물·육가공',
    minorCategory: '저분자 항산화 펩타이드 분획 및 육질 적용',
    year: 2025,
    title: '축산 부산물 유래 단백질 가수분해물의 항산화 펩타이드 규명 및 육질 저장안정성 적용',
    description:
      '효소적 가수분해를 통해 얻은 3 kDa 이하 저분자 펩타이드의 항산화 기전을 밝히고, 한우·돈육 냉장 저장 중 지질 산화 억제 소재로 활용하는 연구입니다.',
    pl: {
      name: '최영준 (박사후연구원)',
      email: 'pl.peptide@gnu.ac.kr',
    },
    members: [
      { name: '한서연 (석사과정)', email: 'member3@gnu.ac.kr' },
    ],
    literature: [
      {
        id: 'lit-03',
        title: 'Enzymatic hydrolysis of meat by-products for bioactive antioxidant peptides',
        authors: 'Lafarga & Hayes',
        year: 2024,
        summary: 'Alcalase와 Flavourzyme 복합 처리 시 소수성 아미노산 노출 증가로 DPPH 소거능이 극대화됨을 정리.',
        link: 'https://pubmed.ncbi.nlm.nih.gov/?term=protein+hydrolysate+antioxidant+peptide',
      },
    ],
    meetings: [
      {
        id: 'meet-02',
        date: '2026-12-16',
        title: '한외여과(3 kDa) 분획 수율 개선 및 TBARS 저장실험 계획',
        author: '최영준 (PL)',
        summary:
          '3 kDa 멤브레인 막힘 현상을 줄이기 위해 10 kDa 1차 여과 후 원심분리 단계를 추가하기로 결정함.',
        checklist: [
          { id: 'chk-04', text: 'Alcalase 가수분해 시간별(2h, 4h, 6h) 가수분해도(DH%) 측정', done: true },
          { id: 'chk-05', text: '한우 등심 패티 TBARS 및 육색(CIE a*) 0·7·14일차 측정', done: false },
        ],
      },
    ],
    achievements: [
      {
        id: 'ach-04',
        type: '논문',
        title: '효소적 단백질 가수분해물의 분자량 분포에 따른 항산화 활성 및 면역 조절 기능 규명',
        authors: '김현욱, 최영준, 한서연',
        venue: 'Food Chemistry & Animal Resources',
        year: 2025,
        link: 'https://pubmed.ncbi.nlm.nih.gov/?term=protein+hydrolysate+antioxidant+peptide',
      },
    ],
    notifications: [],
  },
  {
    id: 'proj-03',
    majorCategory: '초분광(HSI)',
    middleCategory: '신선도·부패 비파괴 판별',
    minorCategory: '한우 등심 고산소 MAP 저장 중 초분광 지질산화 예측',
    year: 2024,
    title: '한우 등심의 숙성 및 가스치환포장(MAP) 조건에 따른 육질 저장안정성 정밀 추적',
    description:
      '냉장 유통 중 미오글로빈 산화, 지질 산화(TBARS), 보수력 및 전단력 변화를 비교하여 최적 포장 조건을 도출한 과제입니다.',
    pl: {
      name: '정민수 (석사과정)',
      email: 'pl.meat@gnu.ac.kr',
    },
    members: [
      { name: '김현욱 (연구책임자)', email: 'khw1097@gmail.com' },
    ],
    literature: [],
    meetings: [],
    achievements: [
      {
        id: 'ach-05',
        type: '논문',
        title: '한우 등심의 냉장 숙성 기간 및 포장 조건에 따른 지질 산화와 육질 저장안정성 비교',
        authors: '김현욱, 정민수',
        venue: 'Meat Science',
        year: 2024,
        link: 'https://scholar.google.com/scholar?q=Hanwoo+beef+lipid+oxidation+storage+stability+MAP',
      },
    ],
    notifications: [],
  },
]
