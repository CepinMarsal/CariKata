import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Documents from './pages/Documents'
import Preprocessing from './pages/Preprocessing'
import SearchPage from './pages/Search'
import Settings from './pages/Settings'

export default function App() {
  return <Routes>
    <Route element={<Layout />}>
      <Route path="/" element={<Dashboard />} />
      <Route path="/documents" element={<Documents />} />
      <Route path="/preprocessing" element={<Preprocessing />} />
      <Route path="/search" element={<SearchPage />} />
      <Route path="/settings" element={<Settings />} />
    </Route>
  </Routes>
}
