#!/bin/sh
cd "$(dirname "$0")" && mkdir -p dist && {
  cat 01-style.html 02-style.html 03-body.html
  echo '<script>'
  cat 10-core.js 20-data.js 30-views.js 40-map.js 42-map3d.js 45-stage.js 50-topic.js 55-repeat.js 57-plan.js 58-react.js 59-symbols.js 60-forms.js 70-backup.js
  echo '</script>'
} > dist/moya-ucheba.html
cat 10-core.js 20-data.js 30-views.js 40-map.js 42-map3d.js 45-stage.js 50-topic.js 55-repeat.js 57-plan.js 58-react.js 59-symbols.js 60-forms.js 70-backup.js > dist/app.js
