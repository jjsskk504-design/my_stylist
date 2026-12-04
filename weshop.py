"""무료 예비 가상 피팅 — WeShopAI Virtual Try-On (Hugging Face 공개 Space, 토큰 없이 무료).

Qwen 서버가 붐비거나 한도가 찼을 때 tryon.env에 TRYON_ENGINE=weshop 으로 바꿔 써요.
옷 사진(main_image)과 사람 사진(background_image)을 보내면 그 옷을 입힌 사진을 돌려줘요. 상의·아우터·하의만 입혀요.
사진은 Space를 거쳐 WeShop 회사 서버로 가서 처리돼요. 하루 무료 한도는 공개돼 있지 않아요.
사용자가 버튼을 눌렀을 때 옷 한 벌마다 한 번만 보내고, 자동으로 다시 보내지 않아요.
호출 방식은 2026-12-04 Space 소스(app.py)와 /gradio_api/info로 확인했어요.
"""
import os

from leffa import image
from qwen_edit import call

API = '/gradio_api/call/generate_image'
SLOTS = ['top', 'outer', 'bottom']


def base():
    return os.environ.get('WESHOP_BASE', 'https://weshopai-weshopai-virtual-try-on.hf.space').rstrip('/')


def _fail(msg=''):
    return RuntimeError('WeShop 무료 서버가 이미지를 만들지 못했어요. 오늘 한도가 찼거나 붐빌 수 있어요. 잠시 뒤 다시 시도해 주세요.')


def tryon(person, garment):
    """person·garment: (mime, base64). 결과도 (mime, base64)로 돌려줘요."""
    return call(base(), API, [image(*garment), image(*person)], _fail)  # 순서: 옷, 사람
