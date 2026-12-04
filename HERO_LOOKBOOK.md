# 메인 히어로 룩북: 코디 사진 규격과 제작 방법 (2026-12-04)

전환 기능은 index.html에 들어 있어요. 지금은 실제 코디 사진이 LOOK 01(기존 히어로) 한 장뿐이라 화면이 그대로예요.
사진을 넣으면 그 수만큼 LOOK 버튼이 생기고 5초마다 1초 크로스페이드로 바뀌어요.

## 1. 기존 AI 가상 피팅으로 만들 수 있는지
지금은 **만들 수 없어요.**
| 엔진 | 상태 | 막힌 이유 |
|---|---|---|
| Gemini 피팅 (gemini-2.5-flash-image) | 키 없음 | Gemini 유료 API 사용 금지 |
| WEARFITS | 키 없음, 실제 호출 0회 | 무료 크레딧 확인 전 호출 금지. 허용 범위가 아바타 1회 + 피팅 1회라 3코디를 만들 수 없음 |
| vton_local | 예비용 보존 | 이 PC는 내장 그래픽이라 실사용이 어렵고, 보존 대상이라 건드리지 않음 |

WEARFITS는 사진을 3D 아바타로 바꿔 렌더링해요. 그래서 결과 그림이 히어로 사진과 얼굴·배경·구도가 달라, 그대로 크로스페이드하면 사람이 바뀌는 것처럼 보일 수 있어요.

## 2. 필요한 사진
| LOOK | 구성 | PC 파일 (3386×1858) | 모바일 파일 (1200×2082) |
|---|---|---|---|
| 01 LEATHER | 지금 히어로 | hero_leather_v3.webp (있음) | hero_leather_mobile_v3.webp (있음) |
| 02 MINIMAL | 차콜 롱코트, 아이보리 니트, 블랙 슬랙스, 미니멀한 가죽 신발 | hero_minimal.webp | hero_minimal_mobile.webp |
| 03 CASUAL | 그레이 니트 또는 집업, 와이드 데님, 스니커즈 | hero_casual.webp | hero_casual_mobile.webp |
| 04 CONTEMPORARY | 오버핏 블레이저, 이너 셔츠, 와이드 팬츠, 미니멀한 액세서리 | hero_contemporary.webp | hero_contemporary_mobile.webp |

- 넣을 곳: `mens_wardrobe/hero/`. 파일 이름은 영문 소문자·숫자·밑줄만 써요(서버 규칙).
- 형식: WebP 품질 80 전후. PC 200KB, 모바일 100KB 안팎이 목표예요.
- **LOOK 01과 픽셀 크기·배경·조명·카메라가 같고, 모델의 위치·크기·자세·얼굴이 같아야** 옷만 갈아입는 것처럼 보여요.
- 사진을 넣은 뒤 index.html의 `HERO.looks`에서 해당 LOOK의 `img`와 `mobile`에 경로를 적어요.

## 3. 만드는 방법
**권장: 지금 히어로 사진에서 옷만 바꾸는 이미지 편집**
1. hero_leather_v3.webp(PC)와 hero_leather_mobile_v3.webp(모바일)를 이미지 편집 AI에 올리고 아래 지시문으로 옷만 바꿔요.
2. 결과를 받으면 제가 로컬에서 원본과 위치를 맞추고, **얼굴·머리 부분은 원본 사진에서 그대로 다시 덮어요.** 그러면 코디가 바뀌어도 얼굴이 100% 같아요.
3. 크기를 맞추고 WebP로 압축해 넣은 뒤 PC·모바일에서 검수해요.

지시문 (LOOK 02 예시, 다른 LOOK은 옷 부분만 바꿔요):
```
Edit only the clothing. Dress the man in a charcoal long coat, an ivory knit sweater, black slacks and minimal black leather shoes.
Keep his face, hairstyle, body proportions, pose, hand positions, position in the frame, background, lighting and camera exactly the same.
Do not change the image size or crop. Photorealistic fashion campaign photo.
```

**다른 방법**
- WEARFITS: 사용자가 무료 크레딧을 확인하고 3코디 호출을 승인해야 해요. 결과는 3D 아바타 그림이라 히어로 배경에 합성해야 하고, 얼굴이 달라 보일 수 있어요.
- 실제 촬영: 같은 자리·같은 조명에서 삼각대로 고정해 옷만 갈아입고 찍어요. 가장 자연스러워요.

## 4. 주의
- 이미지 편집 AI에 올리면 얼굴이 담긴 사진이 외부 서비스로 나가요. 올리는 것은 사용자가 직접 결정하고 직접 해요.
- AI가 자세나 손 위치를 조금씩 바꾸면 전환할 때 몸이 움직이는 것처럼 보여요. 이런 결과는 다시 만들어야 해요.
