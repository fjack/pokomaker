import { useEffect, useRef, useState } from 'react'
import {
  MapPin,
  Trees,
  Sprout,
  Layers,
  House as Home,
  Route,
  Sun,
  Zap,
  Box,
  PaintRoller,
  X,
  Undo2,
  Redo2,
} from 'lucide-react'
import { type Context } from './Map'
import { Sites, Originals } from './Sites'
import { Garden, Climate, House, Styles } from './Garden'
import { Section } from './Section'
import { Roads, Utilities } from './Transit'
import { Appearance } from './Appearance'
import './design.css'

const tabs = [
  ['智能选址', MapPin, Sites],
  ['原始物件', Trees, Originals],
  ['栖息地', Sprout, Garden],
  ['分层剖面', Layers, Section],
  ['入住检查', Home, House],
  ['道路规划', Route, Roads],
  ['环境', Sun, Climate],
  ['电力交通', Zap, Utilities],
  ['外观', Box, Appearance],
  ['风格', PaintRoller, Styles],
] as const
export type Tab = (typeof tabs)[number][0]
type Props = Omit<Context, 'originals' | 'unavailable' | 'inspect'> & {
  initial: Tab
  message: string
  terrain: () => void
  close: () => void
  undo?: () => void
  redo?: () => void
}
export function Workbench(props: Props) {
  const { project, s, map, close, undo, redo } = props
  const options = tabs.filter(([name]) => map >= 0 || ['入住检查', '环境', '外观', '风格'].includes(name))
  const [tab, open] = useState<Tab>(props.initial)
  const objects = props.source?.objects
  const unavailable = !s.initial ? '请选择六张逐格初始地图之一' : (props.source?.errors.join(' · ') ?? '')
  const [, , Tool] = options.find(([name]) => name === tab) || options[0]
  const initial = useRef({ start: props.start, region: props.region, item: props.item })
  const [trial, remember] = useState<Context['trial']>()
  const [site, inspect] = useState<Context['region']>()
  const contextual = tab === '原始物件' || tab === '分层剖面' || tab === '风格'
  const modal = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = modal.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={modal}
      className="design"
      aria-label="规划助手"
      onCancel={close}
      onClick={(e) => {
        if (e.target === modal.current) {
          const r = e.currentTarget.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <div className="d-head">
        <h2>规划助手</h2>
        <span>{map < 0 ? s.label : project.name} · 规划层</span>
        {!s.initial && map >= 0 && (
          <button className="link" onClick={props.terrain}>
            选初始地图
          </button>
        )}
        <button title="撤销上一步" disabled={!undo} onClick={undo}>
          <Undo2 />
        </button>
        <button title="重做上一步" disabled={!redo} onClick={redo}>
          <Redo2 />
        </button>
        <button aria-label="关闭规划助手" onClick={close}>
          <X />
        </button>
      </div>
      <nav aria-label="设计工具">
        {options.map(([name, Icon, Page]) => (
          <button key={name} aria-pressed={Tool === Page} onClick={() => open(name)}>
            <Icon />
            {name}
          </button>
        ))}
      </nav>
      <div className="d-body">
        <Tool
          ctx={{
            ...props,
            ...initial.current,
            ...(site && contextual
              ? {
                  region: site,
                  start: { x: site.x + Math.floor(site.w / 2), z: site.z + Math.floor(site.d / 2) },
                }
              : {}),
            trial,
            inspect: (area, name, current) => {
              remember(current)
              inspect(area)
              open(name)
            },
            originals: objects,
            unavailable,
          }}
        />
      </div>
      {props.message && (
        <div className="d-notice" role="status">
          {props.message}
        </div>
      )}
    </dialog>
  )
}
