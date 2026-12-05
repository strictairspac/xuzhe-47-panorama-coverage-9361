import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {"key": "azimuth", "label": "光轴方位角", "type": "number", "unit": "°", "min": 0, "max": 360, "step": 0.1},
  {"key": "angle", "label": "原始横向视角", "type": "number", "unit": "°", "min": 1, "max": 179, "step": 0.1},
  {"key": "status", "label": "镜头用途", "type": "select", "options": ["已选取", "候补"]},
]

export const seedRecords: Item[] = [
  {"id": "PA01", "name": "正门上方", "group": "北段", "values": {"azimuth": 0, "angle": 82, "status": "已选取"}, "note": "门楣位置用于瞄准光轴。"},
  {"id": "PA02", "name": "北窗与立柱", "group": "东段", "values": {"azimuth": 60, "angle": 78, "status": "已选取"}, "note": "首个转向靠右侧窗柱。"},
  {"id": "PA03", "name": "花架南端", "group": "东段", "values": {"azimuth": 120, "angle": 76, "status": "已选取"}, "note": "画面边缘先预留矫正余量。"},
  {"id": "PA04", "name": "南侧回廊", "group": "南段", "values": {"azimuth": 180, "angle": 82, "status": "已选取"}, "note": "沿标记垫站位拍摄。"},
  {"id": "PA05", "name": "水房侧墙", "group": "西段", "values": {"azimuth": 240, "angle": 78, "status": "已选取"}, "note": "注意与竹帘过渡处细节。"},
  {"id": "PA06", "name": "竹帘入口", "group": "西段", "values": {"azimuth": 300, "angle": 78, "status": "已选取"}, "note": "构图左缘包含半个立柱。"},
  {"id": "PA07", "name": "庭院东角补拍", "group": "候补", "values": {"azimuth": 90, "angle": 80, "status": "候补"}, "note": "仅用于候补机位推演。"},
]
