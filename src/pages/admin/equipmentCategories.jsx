import AdminLayout from './adminLayout.jsx'

function EquipmentCategories({ setPath }) {
  const categories = ['Desktop and Laptop', 'Monitors', 'Projectors', 'Printers', 'Networking', 'Air Conditioning']
  return (
    <AdminLayout setPath={setPath} active="categories" title="Equipment Categories" subtitle="Organize equipment types" actions={<button className="primary-action" disabled title="Not available yet">+ Add Category</button>}>
      <section className="admin-panel">
        
        <div className="category-grid">{categories.map((name, index) => <article key={name}><div className="category-icon">▣</div><div><h3>{name}</h3><p>{index === 0 ? 12 : index + 4} equipment items</p></div><button>Edit</button></article>)}</div>
      </section>
    </AdminLayout>
  )
}
export default EquipmentCategories
