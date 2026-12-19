# 세부 프로젝트 기능 확장 — 운영 설정

## 적용 범위
- PM/PL/PI: 본인이 참여하는 세부 프로젝트의 Drive 폴더 및 PDF 링크, 실험 일정, 회의 일정 기록.
- PI 및 담당 PL: 해당 세부 프로젝트 기록 열람. PM: 자신이 배정된 세부 프로젝트만 열람. 본인 폴더만 수정. 일정 완료/취소는 작성자 또는 PI.
- 기존 프로젝트, 회의록, 체크리스트, 문헌, 성과 데이터는 변경하지 않음.
- PDF 연결은 기존 RAG 자료의 원문 링크 관리이며, 임베딩 생성/검색/문헌 내용 수집을 구현하지 않음.

## Firebase — 필수
1. 운영 Firestore 규칙과 데이터 백업. 현재 배포된 규칙을 확인. 이 추가 규칙은 기존 version 1 project access 구조용이며 version 2 독립 branch에는 적용하지 않는다.
2. [FIRESTORE_DETAIL_WORKSPACE.rules](FIRESTORE_DETAIL_WORKSPACE.rules)의 함수 및 match 블록을 기존 `match /databases/{database}/documents` 안에 삽입. 기존 helper 함수(verified, admin, validMeetingScope, meetingParent, parentAttendeeIds, validText, optionalText, attendanceValidTime, attendanceMinutes) 및 lab_calendar 규칙이 있어야 한다. 이 파일은 독립 전체 규칙 파일이 아니다.
3. 테스트 프로젝트/emulator에서 컴파일 및 권한 테스트 후 운영에 Publish. 이전 전체 규칙을 무조건 덮어쓰지 말 것. 신규 경로의 권한이 없으면 UI에 permission-denied가 표시된다.
4. 테스트: PI, 담당 PL, 배정 PM, 비배정 PM, 정지/미인증 계정; 폴더 생성/수정, 다른 PM 폴더 수정 거부, PDF 링크 등록, 회의 저장/초대 작성, 실험 일정 등록, 통합캘린더 선택 등록 및 상태 동기화. 직접 SDK 접근으로도 권한을 검증할 것.
5. 기존 세부 프로젝트 배열의 인덱스를 변경하지 말 것. 경로에 인덱스 및 subId를 함께 사용하고 서버에서 대응을 확인한다. 재정렬/삭제 기능 추가 시 별도 마이그레이션 필요.

## Google Drive — 선택 기능
- 직접 PDF 링크 등록은 추가 Google API 설정 없이 사용 가능(Drive 공유 권한은 별도).
- PDF 목록 조회: Google Cloud Console에서 Firebase 인증에 사용 중인 Google Cloud 프로젝트의 Google Drive API를 활성화한다. OAuth consent screen에 drive.metadata.readonly scope를 구성하고, 테스트 모드면 해당 연구원 계정을 test users에 추가. 제한된 스코프이므로 조직/공개 앱에 따라 검증 또는 관리자 승인이 필요할 수 있다.
- Google 재인증 동의 팝업에서 로그인된 계정의 메타데이터 읽기 권한을 요청하고 지정한 폴더의 직접 하위 PDF 파일명과 ID만 조회한다. 최대 약 500개, 하위 폴더 재귀 탐색 없음. 파일 원문/임베딩/토큰을 Firestore에 저장하지 않는다. 인증/API 오류 시 링크 직접 등록 사용.
- Google Drive 권한을 자동 변경하거나 문서를 공개하지 않는다.

## 회의 초대
회의 일정 등록 → Google Calendar 추가 또는 참석자 초대 메일 작성. Gmail 작성 화면에 등록된 참석자 주소, 제목, 날짜/시간(KST), 장소, Calendar 추가 링크를 채운다. 작성자가 수신자를 확인하고 직접 전송한다. Gmail API 자동 발송, 전송 여부 확인, Calendar API 자동 생성/수정/취소 동기화는 미구현. 회의록은 기존 등록 기능을 사용.

## 실험 일정
기본적으로 세부 프로젝트 내부 기록. 선택 체크박스를 켜면 통합캘린더에도 일정명·시간·장소를 함께 저장한다(실험 상세 메모는 공유하지 않음). 등록 후 완료/취소만 가능하며 일정 변경은 기존 일정 취소 후 재등록. 공유된 일정 상태는 세부 프로젝트에서 변경. 별도 캘린더 화면에서 수정 시 역방향 동기화는 하지 않음.

현재 운영 Firebase 규칙 및 Google Cloud 설정을 직접 확인/배포하지 못했으므로 위 검증 완료 전 실제 저장/API 사용을 보장하지 않는다.
