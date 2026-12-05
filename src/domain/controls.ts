import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {"key": "trim", "label": "每幅横向缩减角", "type": "number", "unit": "°", "min": 0, "max": 179, "step": 0.1},
  {"key": "overlap", "label": "重叠率下限", "type": "number", "unit": "%", "min": 0, "max": 100, "step": 0.1},
  {"key": "set", "label": "取景集合", "type": "select", "options": ["仅已选取", "纳入候补"]},
]

export const scenarios: Scenario[] = [
  {"name": "原始横幅", "description": "用原始横向视角核对完整覆盖并检查 20% 重叠。", "values": {"trim": 0, "overlap": 20, "set": "仅已选取"}},
  {"name": "竖幅裁边预案", "description": "每幅对称裁减合计 22°，检查原方位是否还接得拢。", "values": {"trim": 22, "overlap": 20, "set": "仅已选取"}},
  {"name": "提高接片冗余", "description": "纳入东角候补，并将接片重叠门槛提高到 32%。", "values": {"trim": 0, "overlap": 32, "set": "纳入候补"}},
]
