import SuperAdminLayout from './superAdminLayout.jsx'
import SharedRetirementAssessment from '../shared/RetirementAssessment.jsx'

function RetirementAssessment({ setPath }) {
  return <SharedRetirementAssessment Layout={SuperAdminLayout} setPath={setPath} />
}

export default RetirementAssessment
