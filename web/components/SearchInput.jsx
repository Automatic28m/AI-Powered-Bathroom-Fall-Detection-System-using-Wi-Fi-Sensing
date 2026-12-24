// Search box above a table
import { Search } from 'lucide-react'

/**
 * @param {{
 *   value: string,
 *   onChange: (value: string) => void,
 *   placeholder: string,
 *   label: string,
 * }} props
 */
export default function SearchInput({ value, onChange, placeholder, label }) {
  return (
    <div className="hub-search">
      <Search className="size-[18px]" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="sedap-input"
        aria-label={label}
      />
    </div>
  )
}
