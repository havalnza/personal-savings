import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { Cents } from '../lib/types'
import { useMoney, useSettings } from '../store/hooks'

export interface DonutItem {
  key: string
  name: string
  emoji?: string
  color: string
  value: Cents
}

export function Donut({ items, center, sub, size = 220 }: { items: DonutItem[]; center: React.ReactNode; sub?: React.ReactNode; size?: number }) {
  const fmt = useMoney()
  const { hideBalance } = useSettings()
  const data = items.filter((i) => i.value > 0)
  return (
    <div className="relative mx-auto shrink-0" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data.length ? data : [{ key: 'empty', name: '', color: 'var(--elev)', value: 1 }]}
            dataKey="value"
            nameKey="name"
            innerRadius="68%"
            outerRadius="100%"
            paddingAngle={0}
            stroke="var(--card)"
            strokeWidth={2}
            startAngle={90}
            endAngle={-270}
            isAnimationActive
            animationDuration={700}
            cornerRadius={4}
          >
            {(data.length ? data : [{ key: 'empty', color: 'var(--elev)' }]).map((d) => (
              <Cell key={d.key} fill={d.color} />
            ))}
          </Pie>
          {data.length > 0 && (
            <Tooltip
              cursor={false}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as DonutItem
                return (
                  <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-lg">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: p.color }} />
                      <span className="font-medium">
                        {p.emoji} {p.name}
                      </span>
                    </div>
                    <div className="num mt-0.5 text-muted">{hideBalance ? '••••' : fmt(p.value)}</div>
                  </div>
                )
              }}
            />
          )}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        {center}
        {sub && <div className="text-xs text-muted">{sub}</div>}
      </div>
    </div>
  )
}
