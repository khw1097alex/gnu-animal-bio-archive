import { useState } from 'react'
import Header from './components/Header'
import ResearchArchive from './components/ResearchArchive'
import ContentIdeas from './components/ContentIdeas'
import {
  initialResearchArchive,
  initialContentIdeas,
} from './data/sampleData'

// 전체 앱의 최상위 컴포넌트 (연구 아카이브와 콘텐츠 아이디어 상태를 로컬에서 관리)
export default function App() {
  const [activeTab, setActiveTab] = useState('archive')
  const [archiveItems, setArchiveItems] = useState(initialResearchArchive)
  const [ideas, setIdeas] = useState(initialContentIdeas)

  const handleAddArchiveItem = (newItem) => {
    setArchiveItems((prev) => [newItem, ...prev])
  }

  const handleAddIdea = (newIdea) => {
    setIdeas((prev) => [newIdea, ...prev])
  }

  const handleUpdateIdea = (id, updatedFields) => {
    setIdeas((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updatedFields } : item)),
    )
  }

  const handleDeleteIdea = (id) => {
    setIdeas((prev) => prev.filter((item) => item.id !== id))
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        archiveCount={archiveItems.length}
        ideasCount={ideas.length}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {activeTab === 'archive' ? (
          <ResearchArchive
            items={archiveItems}
            onAddItem={handleAddArchiveItem}
          />
        ) : (
          <ContentIdeas
            ideas={ideas}
            archiveItems={archiveItems}
            onAddIdea={handleAddIdea}
            onUpdateIdea={handleUpdateIdea}
            onDeleteIdea={handleDeleteIdea}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        경상국립대학교 동물생명융합학부 · 연구 아카이브 및 콘텐츠 아이디어 프로토타입 (Vite + React + Tailwind CSS)
      </footer>
    </div>
  )
}
