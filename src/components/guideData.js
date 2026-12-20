// Each step supplies the same copy to the guide, quick help and field hints.
export const topics = [
 ['register','연구원 등록','Registration','members',[
  ['login','PL PM','Google 로그인','Sign in','연구실에서 계속 사용할 Google 계정으로 로그인하세요.','Use the Google account you will keep using in the lab.'],
  ['photo','PL PM','가입 신청','Apply','국·영문 이름과 소속, 학위과정, 본인 사진을 등록하고 개인정보 이용에 동의한 후 제출하세요.','Enter your name and affiliation in Korean and English, select your degree, upload your photo and consent to data use before submitting.'],
  ['membership','PI','연구실원 승인관리','Review membership','통합 승인관리에서 신청자를 확인하고 역할과 메뉴 권한을 지정한 뒤 승인하세요. 졸업 시에는 기록 보존을 위해 졸업자로 전환하세요.','Open Approvals, check the applicant, assign a role and menu access, then approve. Change graduates to Graduated to retain their records.','approvals'],
  ['access','PL PM','메뉴 확인','Check access','승인 후 허용된 메뉴가 나타납니다. 프로젝트가 보이지 않으면 PI에게 메뉴 권한과 해당 과제 배정을 모두 확인하세요.','Your menus appear after approval. If a project is missing, ask the PI to check both project access and your assignment.']
 ]],
 ['project','프로젝트 등록','Projects','projects',[
  ['title','PI','프로젝트 등록','Create a project','기획 또는 수행에서 제목만 입력해 등록하세요. PL은 지금 선택하거나 나중에 참여자 관리에서 지정할 수 있습니다.','Create a project in Planning or Execution with just a title. Assign the PL now or later in the team settings.','planning'],
  ['team','PI','연구원 배정','Assign the team','프로젝트 접근 권한이 있는 승인 연구원 중 담당 PL과 참여 PM을 지정하세요. 역할은 과제별로 다를 수 있습니다.','Select the PL and PMs from approved researchers with project access. Roles can differ across projects.'],
  ['details','PL','기본정보 입력','Complete details','담당 과제의 기본정보에서 영문명, 과제번호, 기관, 연구기간과 개요를 저장하세요. 국문 제목과 팀 변경은 PI에게 요청하세요.','Open Project Information to save the English title, grant ID, institutions, dates and overview. Ask the PI to change the Korean title or team.'],
  ['annual','PL PI','연차별 목표','Set annual targets','연차별 성과관리에서 기준연도와 성과 유형별 목표 수량을 확인하고 저장하세요.','In Annual Performance, check the reporting year and target count for each output type, then save.'],
  ['stage','PI','단계 관리','Manage stages','기획이 끝나면 기본정보에서 수행으로 전환하세요. 연구 종료 후 종료 단계에서 보고서와 후속 성과를 관리하세요.','Move the project from Planning to Execution in Project Information. Use Completion for reports and follow-up outputs.','outputs'],
  ['assignment','PM','참여 확인','Check assignment','수행에서 배정된 과제를 열고 연구목표와 본인이 참여할 세부 프로젝트를 확인하세요.','Open your project in Execution and check its objectives and your subprojects.']
 ]],
 ['sub','세부 프로젝트 운영','Subprojects','projects',[
  ['design','PL PI','세부 프로젝트 등록','Design the study','수행 → 핵심 프로젝트 → 세부 프로젝트 등록에서 제목, 목적, 기간, 처리구, 반복 수와 분석 방법을 작성하세요.','Open Execution → Core project → New Detailed Project. Enter the title, objective, dates, treatments, replicates and analysis methods.'],
  ['targets','PL','참여자와 목표성과','Set participants and outputs','등록 전 참여자를 한 명 이상 선택하고 목표성과별 유형, 예상 제목과 목표일을 입력하세요.','Select at least one participant and provide an output type, tentative title and target date for each planned output before creating the subproject.'],
  ['experiment','PL PM','문헌조사와 실험','Review and run experiments','본인이 참여하는 세부 과제에서 실험 설계를 확인하고 관련 문헌을 정리하세요. 실험 일정을 등록하고 완료 여부를 확인하세요.','Review the design and literature for your assigned subproject. Schedule the experiment and check its completion status.'],
  ['meeting','PL PM','회의와 해결과제','Track tasks','회의·체크리스트에서 논의 내용과 결정 사항을 기록하고 담당자와 기한을 확인하세요. 담당자는 진행 상황을 갱신하세요.','Use Meetings & Tasks to record decisions, owners and deadlines. Update progress on tasks assigned to you.'],
  ['results','PL PM PI','결과 공유','Share findings','결과 공유에서 실험 결과를 확인하고 추가 실험이 필요하면 PL과 일정을 조율하세요. 연구성과에서 목표 대비 결과를 검토하세요.','Review shared results and arrange follow-up work with the PL. Compare outputs with targets in Research Outputs.']
 ]],
 ['work','근무관리','Attendance','attendance',[
  ['clock','PL PM','출퇴근 기록','Clock in and out','근무관리에서 출근과 퇴근을 각각 등록하세요. 시간 단위 외출이 승인된 날도 실제 출퇴근을 기록하세요.','Check in and out in Attendance, including days with an approved hourly outing.'],
  ['hours','PL PM','휴가·외출·출장 신청','Request time away','날짜, 유형, 시작 시각, 시간 수와 사유를 확인하고 제출하세요. 제출 후 수정은 PI에게 요청하세요.','Check the date, type, start time, hours and reason before submitting. Ask the PI for any subsequent changes.'],
  ['balance','PL PM PI','잔여 연차 계산','Check your balance','연 15일(120시간)에서 휴가와 외출을 합산해 8시간당 하루씩 차감합니다. 승인된 예정분도 포함합니다. 출장·병가(생리공결)·기타 부재는 제외합니다.','Annual leave and outings draw from 120 hours (15 days) per year, including approved future hours. Eight hours equal one day. Trips, sick or menstrual leave and other absences are excluded.'],
  ['correction','PL PM','누락 기록 정정','Correct a missed entry','해당 날짜에서 근무 정정 신청을 열고 올바른 시각과 사유를 제출하세요. 승인 후 기록을 확인하세요.','Select the date, open Correction and submit the correct times and reason. Check the record after approval.'],
  ['workReview','PI','신청 검토','Review requests','통합 승인관리에서 신청 내용과 시간 중복을 확인한 후 승인 또는 반려하세요. 전체 관리에서 잔여 연차를 확인하세요.','Review requests and overlapping times in Approvals. Approve or reject, then check balances in Lab Attendance.','approvals']
 ]],
 ['goals','개인성과관리','Individual performance','individual',[
  ['area','PL PM','성과영역 선택','Choose a category','개인연구, 논문, 학술활동, 지식재산권, 연구역량 개발 중 선택하세요. 프로젝트 참여는 배정 정보로 자동 집계됩니다.','Choose thesis research, publications, academic activities, intellectual property or skills. Project participation is counted automatically from assignments.'],
  ['author','PL PM','논문과 저자 역할','Select authorship','SCI 또는 KCI를 선택하고 논문명, 학술지와 투고예정일을 입력하세요. 제1저자는 주저자, 동등 기여 제1저자는 공동주저자, 그 외 참여 저자는 공저자입니다.','Select SCI or KCI and enter the title, journal and planned submission date. Choose first author, co-first author for equal first authorship, or co-author for other authors.'],
  ['month','PL PM','학술활동','Conference month','학술발표 또는 구두발표를 선택하고 학회명과 발표제목을 따로 입력하세요. 학회 일정은 연도와 월만 선택합니다.','Choose a conference or oral presentation. Enter the conference name and presentation title separately, then select only the year and month.'],
  ['invention','PL PM','지식재산권','Name the invention','발명명에 출원 또는 등록할 발명의 구체적인 명칭을 적으세요.','Use the specific title of the invention you intend to file or register.'],
  ['lock','PL PM','저장 및 목표 승인 요청','Request goal approval','저장 전 목표와 예정일을 검토하세요. 저장 후 목표는 PI만 수정할 수 있습니다.','Review the goal and deadline before saving. Only the PI can edit a saved goal.'],
  ['goalReview','PI','1차 승인','Approve the goal','통합 승인관리에서 목표의 유형, 수량, 기한을 확인하고 승인하세요.','Check the type, quantity and deadline in Approvals before approving the goal.','approvals'],
  ['due','PL PM','예정일 경고','Track deadlines','투고예정일은 학술지에 제출할 날짜입니다. 예정일 경고는 1개월, 2주, 1주, 3일 이내 순으로 표시됩니다.','Use the date you plan to submit to the journal. Deadline reminders appear within one month, two weeks, one week and three days.'],
  ['proof','PL PM','실적 승인 요청','Submit results','승인된 목표에서 실적 승인 요청을 누르고 실적 수량과 내용, 증빙 또는 연결 성과를 제출하세요. 목표 미달 시 사유를 쓰고 보완 요청 시 다시 제출하세요.','Open an approved goal and request result approval. Enter the count, summary and evidence or a linked output. Explain any shortfall and resubmit if revisions are requested.'],
  ['resultReview','PI','2차 승인','Verify results','증빙을 검토해 보완을 요청하거나 최종 승인하세요. 전체 관리 → 성과관리에서 집계 결과를 확인하세요.','Check evidence and request revisions or approve the result. Check totals under Administration → Laboratory Performance.','approvals']
 ]],
 ['daily','대시보드와 일정','Dashboard & calendar','dashboard',[
  ['calendar','PI PL PM','일정 확인','Review the calendar','대시보드에서 날짜를 선택하고 실험 일정에 마우스를 올리거나 해당 일정을 열어 세부 내용을 확인하세요.','Select a date on the dashboard. Hover over an experiment or open the event to view details.','schedule'],
  ['events','PI PL PM','일정 등록','Add an event','실험 일정을 등록하기 전 중복을 확인하세요. 연구실 공통 일정은 PI가 등록합니다.','Check for conflicts before scheduling an experiment. The PI adds lab-wide events.']
 ]],
 ['admin','전체 관리와 승인','Administration','approvals',[
  ['queue','PI','통합 승인관리','Process approvals','승인 대기에서 가입, 근무, 목표, 실적을 구분해 검토하세요. 연구실원 승인관리에서 역할과 메뉴 권한을 조정하세요.','Check pending membership, attendance, goal and result requests separately. Manage roles and menu access under Membership Approval.'],
  ['labWork','PI','전체 근무관리','Lab attendance','연구원별 출퇴근과 승인된 휴가 사용량을 검토하세요.','Review attendance and approved leave usage for each researcher.','teamAttendance'],
  ['labGoals','PI','전체 성과관리','Lab performance','평가 기간을 선택하고 개인별 목표와 승인 실적의 합계를 확인하세요.','Choose a review period and inspect totals of individual goals and approved results.','performance'],
  ['notice','PI','공지 및 알림','Send notices','수신자와 내용을 확인하세요. 메일 작성 후 메일 앱에서 발송하고 회의는 Google 캘린더에서 초대를 확인하세요.','Check recipients and content. Send the prepared message in your mail app and review meeting invitations in Google Calendar.','groupNotice']
 ]]
]
export const hints = Object.fromEntries(topics.flatMap(t=>t[4]).map(step=>[step[0],step]))
export const faq = [
 ['프로젝트가 왜 안 보이나요?','Why is a project missing?','access'],
 ['프로젝트 생성 버튼이 없어요.','Why can’t I create a project?','title'],
 ['출근이나 퇴근 기록을 잊었어요.','I missed a clock entry.','correction'],
 ['외출한 날도 출근을 기록하나요?','Do I check in on an outing day?','clock'],
 ['잔여 연차가 예상보다 적어요.','Why is my balance lower than expected?','balance'],
 ['목표를 저장한 뒤 수정할 수 있나요?','Can I edit a saved goal?','lock'],
 ['실적 승인에 필요한 자료는 무엇인가요?','What evidence should I submit?','proof']
]
