import {CalendarDays, Users, FolderTree, Clock, ChartColumn, ClipboardCheck, Megaphone} from 'lucide-react'

const pages={
 schedule:[CalendarDays,'일일 상황판','Daily Board · KST'],
 planning:[FolderTree,'프로젝트 기획','Project Planning'],
 projects:[FolderTree,'프로젝트 수행','Active Projects'],
 outputs:[FolderTree,'종료 프로젝트','Closed Projects'],
 members:[Users,'연구실원 현황','Members'],
 approvals:[ClipboardCheck,'통합 승인관리','Approvals'],
 attendance:[Clock,'내 근무','Attendance · KST'],
 teamAttendance:[Clock,'연구실 근무','Lab Attendance · KST'],
 individual:[ClipboardCheck,'개인성과관리','Individual Performance'],
 performance:[ChartColumn,'성과관리','Laboratory Performance'],
 groupNotice:[Megaphone,'공지 및 알림','Lab Notices · Group Chat & Email']
}

export default function PageTitle({page,children}){
 const [Icon,title,english]=pages[page]
 return <div className="page-title">
  <div className="page-identity">
   <span aria-hidden="true"><Icon size={23} strokeWidth={1.7}/></span>
   <h1>{title}<small lang="en">({english})</small></h1>
  </div>
  {children}
 </div>
}
