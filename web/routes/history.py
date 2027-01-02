"""最近播放 API — 全设备共享，存于 library.db 的 recent_plays 表。

所有设备/浏览器读写同一份数据，取代原先各浏览器 localStorage 各自为战的做法。
除了「听过哪个作品」，还记录「听到哪一曲、哪一秒」，供二级页面按天回看与续听。
"""
from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

history_bp = Blueprint("history", __name__)

# 保留条数：二级页面按天分组展示，需要比原先的 5 条更长的时间跨度
_LIMIT = 60
# 保留天数：历史记录只回看最近 7 天
_KEEP_DAYS = 7


def _num(raw) -> float:
    """把前端传来的进度值转成秒（容错：空值 / 非法值一律当 0）。"""
    try:
        v = float(raw)
    except (TypeError, ValueError):
        return 0.0
    if v != v or v < 0 or v == float("inf"):   # NaN / 负数 / inf
        return 0.0
    return round(v, 1)


@history_bp.route("/history/recent", methods=["GET"])
def get_recent():
    """返回最近 7 天的播放列表（最新在前，含曲目与进度）。"""
    db = current_app.config["DB"]
    return jsonify({"items": db.list_recent_plays(_LIMIT, keep_days=_KEEP_DAYS)})


@history_bp.route("/history/recent", methods=["POST"])
def post_recent():
    """记录一次播放。body: {source_id, title?, track_rel?, track_name?, pos?, dur?}。

    title 以 works 表为准（前端传的作回退）；cover 统一用本地封面接口，
    与前端卡片一贯使用的 /api/cover/<sid>?v=2 保持一致。
    pos / dur 为当前曲目的播放进度与总时长（秒），用于二级页面显示「上次听到哪里」。
    """
    db = current_app.config["DB"]
    data = request.get_json(force=True, silent=True) or {}
    sid = (data.get("source_id") or "").strip()
    if not sid:
        return jsonify({"error": "missing_source_id"}), 400

    w = db.get_work(sid) or {}
    title = w.get("title") or data.get("title") or ""
    cover = f"/api/cover/{sid}?v=2"
    db.add_recent_play(
        sid, title, cover, _LIMIT,
        track_rel=(data.get("track_rel") or "").strip(),
        track_name=(data.get("track_name") or "").strip(),
        pos=_num(data.get("pos")),
        dur=_num(data.get("dur")),
        keep_days=_KEEP_DAYS,
    )
    return jsonify({"ok": True, "items": db.list_recent_plays(_LIMIT, keep_days=_KEEP_DAYS)})
