# Модель врагов

**RobotExpressive.glb** — Tomás Laulhé (Quaternius), лицензия **CC0 1.0** (общественное достояние).
Правки для glTF: Don McCurdy (морфы лица, конвертация FBX2GLTF, чистка материалов).

Источник: репозиторий three.js, тег r169,
https://github.com/mrdoob/three.js/tree/r169/examples/models/gltf/RobotExpressive
Автор просит, если нравится, поддержать его Patreon: https://www.patreon.com/quaternius

Анимации в файле: Dance, Death, Idle, Jump, No, Punch, Running, Sitting, Standing, ThumbsUp, Walking, WalkJump, Wave, Yes.
В игре используются Idle, Running, Jump и Death.

Файл лежит без изменений. Масштаб (до роста капсулы игрока ≈ 11,3) и перекраска в палитру игры
(корпус `#f40709`, суставы `#e1d9cf`) делаются в коде, в `src/bots.js` → `loadBotModel()`.

`vendor/three/jsm/utils/SkeletonUtils.js` — из three.js r169, лицензия MIT; нужен, чтобы клонировать скелет на 8 ботов.
