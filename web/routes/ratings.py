"""作品评价 API — 存于 library.db 的 ratings 表，单人使用。

作品详情页底部评价栏读写这里（星级 + 评语）；设置里的「我的评价」列出全部已评价作品。
"""
from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

ratings_bp = Blueprint("ratings", __name__)


@ratings_bp.route("/ratings", methods=["GET"])
def list_ratings():
    """所有已评价的作品（最新评价在前）。"""
    db = current_app.config["DB"]
    return jsonify({"items": db.list_ratings()})


@ratings_bp.route("/ratings/<source_id>", methods=["GET"])
def get_rating(source_id: str):
    db = current_app.config["DB"]
    return jsonify(db.get_rating(source_id))


@ratings_bp.route("/ratings/<source_id>", methods=["POST", "PUT"])
def set_rating(source_id: str):
    """body: {value?: 0~5, comment?: string}，value 为 0 且无评语时清除评价。"""
    db = current_app.config["DB"]
    data = request.get_json(force=True, silent=True) or {}
    try:
        value = int(data.get("value") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "bad_value"}), 400
    if value < 0 or value > 5:
        return jsonify({"error": "bad_value"}), 400
    comment = data.get("comment")
    if comment is not None and not isinstance(comment, str):
        comment = str(comment)
    saved = db.set_rating(source_id, value, comment)
    return jsonify({"ok": True, **saved})
