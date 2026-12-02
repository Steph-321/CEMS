import AdminLayout from './adminLayout.jsx'
import SharedRetirementAssessment from '../shared/RetirementAssessment.jsx'

function RetirementAssessment({ setPath }) {
  return <SharedRetirementAssessment Layout={AdminLayout} setPath={setPath} />
}

export default RetirementAssessment
