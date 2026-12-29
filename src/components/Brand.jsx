import { ScanFace } from 'lucide-react'

export default function Brand({ compact = false }) {
  return (
    <div className={`brand-lockup ${compact ? 'brand-lockup--compact' : ''}`}>
      <span className="brand-symbol"><ScanFace size={21} strokeWidth={2.2} /></span>
      {!compact && <span className="brand-word">smart<span>face</span></span>}
    </div>
  )
}
