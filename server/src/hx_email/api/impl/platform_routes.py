from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field

from hx_email.api.dependencies import require_user
from hx_email.api.schemas import (
    PlatformBindingCreate,
    PlatformBindingUpdate,
    PlatformCandidateRequest,
    PlatformWrite,
)
from hx_email.api.serializers import (
    serialize_platform,
    serialize_platform_binding,
    serialize_platform_candidate,
)
from hx_email.config import Settings
from hx_email.server.workspace.impl.recognition import (
    accept_scan_item,
    analyze_email_platforms,
    scan_historical_messages,
    scan_item_dict,
)
from hx_email.server.workspace.platforms import (
    DuplicatePlatformBindingError,
    DuplicatePlatformNameError,
    InvalidPlatformBindingStatusError,
    create_platform,
    create_platform_binding,
    delete_platform,
    list_all_platform_bindings,
    list_platform_bindings,
    list_platforms,
    suggest_platform_candidates,
    update_platform,
    update_platform_binding,
)


class PlatformScanAcceptRequest(BaseModel):
    platform: str = Field(min_length=1)
    usable_email_ids: list[int] = []


def register_platform_routes(router: APIRouter, settings: Settings) -> None:
    @router.post("/platforms", status_code=status.HTTP_201_CREATED)
    def create_user_platform(
        payload: PlatformWrite,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        try:
            platform = create_platform(settings, user.id, payload.name)
        except DuplicatePlatformNameError as error:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
        return serialize_platform(platform)

    @router.get("/platforms")
    def get_platforms(
        authorization: Annotated[str | None, Header()] = None,
        q: str | None = None,
    ) -> dict[str, list[dict[str, object]]]:
        user = require_user(settings, authorization)
        return {
            "platforms": [
                serialize_platform(platform) for platform in list_platforms(settings, user.id, q)
            ]
        }

    @router.put("/platforms/{platform_id}")
    def update_user_platform(
        platform_id: int,
        payload: PlatformWrite,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        try:
            platform = update_platform(settings, user.id, platform_id, payload.name)
        except DuplicatePlatformNameError as error:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
        if platform is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Platform not found")
        return serialize_platform(platform)

    @router.delete("/platforms/{platform_id}", status_code=status.HTTP_204_NO_CONTENT)
    def delete_user_platform(
        platform_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> None:
        user = require_user(settings, authorization)
        if not delete_platform(settings, user.id, platform_id):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Platform not found")

    @router.post("/platform-candidates")
    def get_platform_candidates(
        payload: PlatformCandidateRequest,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, list[dict[str, object]]]:
        require_user(settings, authorization)
        return {
            "platform_candidates": [
                serialize_platform_candidate(candidate)
                for candidate in suggest_platform_candidates(
                    payload.sender, payload.subject, payload.body
                )
            ]
        }

    from hx_email.api.impl.platform_rule_routes import register_platform_rule_routes

    register_platform_rule_routes(router, settings)
    register_platform_scan_routes(router, settings)
    register_platform_binding_routes(router, settings)


def register_platform_scan_routes(router: APIRouter, settings: Settings) -> None:
    @router.post("/platforms/scan")
    def scan_platforms(
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, list[dict[str, object]]]:
        """一键识别全部历史邮件, 返回按规则/域名聚合的平台候选。"""
        user = require_user(settings, authorization)
        return {
            "items": [scan_item_dict(item) for item in scan_historical_messages(settings, user.id)]
        }

    @router.post("/platforms/scan/accept")
    def accept_platform_scan(
        payload: PlatformScanAcceptRequest,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        """把识别出的平台纳入平台目录并创建绑定(用户显式确认)。"""
        user = require_user(settings, authorization)
        try:
            return accept_scan_item(
                settings,
                user.id,
                payload.platform,
                list(payload.usable_email_ids),
            )
        except ValueError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error

    @router.post("/usable-emails/{usable_email_id}/platforms/analyze")
    def analyze_usable_email_platforms(
        usable_email_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, list[dict[str, object]]]:
        """分析该邮箱的历史邮件(仅按已配置规则), 自动创建平台并绑定。"""
        user = require_user(settings, authorization)
        try:
            results = analyze_email_platforms(settings, user.id, usable_email_id)
        except ValueError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        return {"results": results}


def register_platform_binding_routes(router: APIRouter, settings: Settings) -> None:
    @router.post(
        "/usable-emails/{usable_email_id}/platform-bindings", status_code=status.HTTP_201_CREATED
    )
    def create_user_platform_binding(
        usable_email_id: int,
        payload: PlatformBindingCreate,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        try:
            binding = create_platform_binding(
                settings,
                user.id,
                usable_email_id,
                payload.platform_id,
                payload.status,
                payload.notes,
            )
        except DuplicatePlatformBindingError as error:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
        except InvalidPlatformBindingStatusError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        if binding is None:
            detail = "Usable email or platform not found"
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        return serialize_platform_binding(binding)

    @router.get("/usable-emails/{usable_email_id}/platform-bindings")
    def get_user_platform_bindings(
        usable_email_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, list[dict[str, object]]]:
        user = require_user(settings, authorization)
        bindings = list_platform_bindings(settings, user.id, usable_email_id)
        if bindings is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Usable email not found"
            )
        return {"platform_bindings": [serialize_platform_binding(binding) for binding in bindings]}

    @router.get("/platform-bindings")
    def get_all_user_platform_bindings(
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, list[dict[str, object]]]:
        """平台页一次取全部绑定.
        .agents/notes/implemented/bug-fix/2026-12-29-platform-bindings-batch.md
        """
        user = require_user(settings, authorization)
        bindings = list_all_platform_bindings(settings, user.id)
        return {"platform_bindings": [serialize_platform_binding(binding) for binding in bindings]}

    @router.put("/platform-bindings/{binding_id}")
    def update_user_platform_binding(
        binding_id: int,
        payload: PlatformBindingUpdate,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        user = require_user(settings, authorization)
        try:
            binding = update_platform_binding(
                settings,
                user.id,
                binding_id,
                payload.status,
                payload.notes,
            )
        except InvalidPlatformBindingStatusError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        if binding is None:
            detail = "Platform binding not found"
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        return serialize_platform_binding(binding)
