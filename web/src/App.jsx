import { Navigate, Route, Routes } from 'react-router-dom'
import University from './pages/University.jsx'
import Student from './pages/Student.jsx'
import Employer from './pages/Employer.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/university" replace />} />
      <Route path="/university" element={<University />} />
      <Route path="/student" element={<Student />} />
      <Route path="/employer" element={<Employer />} />
    </Routes>
  )
}