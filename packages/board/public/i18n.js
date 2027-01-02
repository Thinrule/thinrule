/**
 * Design Board 10-Language UI Localization Engine (zero dependencies, zero em-dashes).
 * Supported UI locales: EN (default), DE, ES, FR, RU, PT, IT, JA, KO, ZH.
 * - Board UI chrome translates instantly (< 2ms) without page reload.
 * - User comments, specs, and live app content stay untouched in their native language.
 */

export const BOARD_LOCALES = Object.freeze([
  { code: 'en', short: 'EN', native: 'English', label: 'English' },
  { code: 'de', short: 'DE', native: 'Deutsch', label: 'German' },
  { code: 'es', short: 'ES', native: 'Español', label: 'Spanish' },
  { code: 'fr', short: 'FR', native: 'Français', label: 'French' },
  { code: 'ru', short: 'RU', native: 'Русский', label: 'Russian' },
  { code: 'pt', short: 'PT', native: 'Português', label: 'Portuguese' },
  { code: 'it', short: 'IT', native: 'Italiano', label: 'Italian' },
  { code: 'ja', short: 'JA', native: '日本語', label: 'Japanese' },
  { code: 'ko', short: 'KO', native: '한국어', label: 'Korean' },
  { code: 'zh', short: 'ZH', native: '中文', label: 'Chinese' },
]);

export const BOARD_LOCALE_CODES = new Set(BOARD_LOCALES.map((l) => l.code));
const LOCALE_STORAGE_KEY = 'board_ui_locale_v1';

// Exact UI phrase dictionary keyed by canonical English phrase (plus common RU preset labels -> EN/all locales)
const PHRASES = {
  // Common catalog state labels normalized for all 10 languages (including EN)
  'Заполнен': { en: 'Populated', de: 'Gefüllt', es: 'Con datos', fr: 'Rempli', ru: 'Заполнен', pt: 'Preenchido', it: 'Compilato', ja: 'データあり', ko: '데이터 있음', zh: '有数据' },
  'Пустой': { en: 'Empty', de: 'Leer', es: 'Vacío', fr: 'Vide', ru: 'Пустой', pt: 'Vazio', it: 'Vuoto', ja: '空の状態', ko: '빈 상태', zh: '空状态' },
  'Загрузка': { en: 'Loading', de: 'Laden', es: 'Cargando', fr: 'Chargement', ru: 'Загрузка', pt: 'Carregando', it: 'Caricamento', ja: '読み込み中', ko: '로딩 중', zh: '加载中' },
  'Ошибка': { en: 'Error', de: 'Fehler', es: 'Error', fr: 'Erreur', ru: 'Ошибка', pt: 'Erro', it: 'Errore', ja: 'エラー', ko: '오류', zh: '错误' },
  'Только чтение': { en: 'Read-only', de: 'Schreibgeschützt', es: 'Solo lectura', fr: 'Lecture seule', ru: 'Только чтение', pt: 'Somente leitura', it: 'Sola lettura', ja: '閲覧のみ', ko: '읽기 전용', zh: '只读' },

  // Login
  'Board password': { de: 'Board-Passwort', es: 'Contraseña del tablero', fr: 'Mot de passe du tableau', ru: 'Пароль доски', pt: 'Senha do painel', it: 'Password della board', ja: 'ボードパスワード', ko: '보드 비밀번호', zh: '看板密码' },
  'Enter password': { de: 'Passwort eingeben', es: 'Introducir contraseña', fr: 'Saisir le mot de passe', ru: 'Введите пароль', pt: 'Digite a senha', it: 'Inserisci password', ja: 'パスワードを入力', ko: '비밀번호 입력', zh: '输入密码' },
  'Open board': { de: 'Board öffnen', es: 'Abrir tablero', fr: 'Ouvrir le tableau', ru: 'Открыть доску', pt: 'Abrir painel', it: 'Apri board', ja: 'ボードを開く', ko: '보드 열기', zh: '打开看板' },

  // Topbar & Left Rail
  'Copy comments': { de: 'Kommentare kopieren', es: 'Copiar comentarios', fr: 'Copier les commentaires', ru: 'Копировать комменты', pt: 'Copiar comentários', it: 'Copia commenti', ja: 'コメントをコピー', ko: '댓글 복사', zh: '复制评论' },
  'Copy instructions': { de: 'Anweisungen kopieren', es: 'Copiar instrucciones', fr: 'Copier les instructions', ru: 'Копировать инструкции', pt: 'Copiar instruções', it: 'Copia istruzioni', ja: '指示をコピー', ko: '지시사항 복사', zh: '复制指令' },
  'Copy prompt': { de: 'Prompt kopieren', es: 'Copiar prompt', fr: 'Copier le prompt', ru: 'Копировать промпт', pt: 'Copiar prompt', it: 'Copia prompt', ja: 'プロンプトをコピー', ko: '프롬프트 복사', zh: '复制提示词' },
  'Connect agent': { de: 'Agent verbinden', es: 'Conectar agente', fr: 'Connecter un agent', ru: 'Подключить агента', pt: 'Conectar agente', it: 'Collega agente', ja: 'エージェント接続', ko: '에이전트 연결', zh: '连接代理' },
  'Screen map': { de: 'Screen-Karte', es: 'Mapa de pantallas', fr: 'Carte des écrans', ru: 'Карта экранов', pt: 'Mapa de telas', it: 'Mappa schermi', ja: '画面マップ', ko: '화면 맵', zh: '页面地图' },
  'Review': { de: 'Review', es: 'Revisión', fr: 'Revue', ru: 'Ревью', pt: 'Revisão', it: 'Revisione', ja: 'レビュー', ko: '리뷰', zh: '评审' },
  'Interact': { de: 'Interagieren', es: 'Interactuar', fr: 'Interagir', ru: 'Клик', pt: 'Interagir', it: 'Interagisci', ja: '操作', ko: '상호작용', zh: '交互' },
  'Comment': { de: 'Kommentar', es: 'Comentar', fr: 'Commenter', ru: 'Пин', pt: 'Comentar', it: 'Commenta', ja: 'ピン', ko: '핀', zh: '批注' },
  'Approved': { de: 'Freigegeben', es: 'Aprobado', fr: 'Approuvé', ru: 'Утверждено', pt: 'Aprovado', it: 'Approvato', ja: '承認済み', ko: '승인됨', zh: '已批准' },
  'Interface language': { de: 'Sprache', es: 'Idioma', fr: 'Langue', ru: 'Язык интерфейса', pt: 'Idioma', it: 'Lingua', ja: '表示言語', ko: '인터페이스 언어', zh: '界面语言' },
  'Appearance & Sound Studio': { de: 'Design & Sound Studio', es: 'Estudio de diseño y sonido', fr: 'Studio d\'apparence et son', ru: 'Оформление и звук', pt: 'Estúdio de aparência e som', it: 'Studio aspetto e audio', ja: '外観とサウンド', ko: '외관 및 사운드 스튜디오', zh: '外观与声音工作室' },
  'Dark': { de: 'Dunkel', es: 'Oscuro', fr: 'Sombre', ru: 'Тёмная', pt: 'Escuro', it: 'Scuro', ja: 'ダーク', ko: '다크', zh: '深色' },
  'Light': { de: 'Hell', es: 'Claro', fr: 'Clair', ru: 'Светлая', pt: 'Claro', it: 'Chiaro', ja: 'ライト', ko: '라이트', zh: '浅色' },
  'Sync': { de: 'Sync', es: 'Sync', fr: 'Sync', ru: 'Авто', pt: 'Sync', it: 'Sync', ja: '同期', ko: '동기화', zh: '同步' },
  'Screens': { de: 'Screens', es: 'Pantallas', fr: 'Écrans', ru: 'Экраны', pt: 'Telas', it: 'Schermi', ja: '画面', ko: '화면', zh: '页面' },
  'Search screens...': { de: 'Screens suchen...', es: 'Buscar pantallas...', fr: 'Rechercher un écran...', ru: 'Поиск экранов...', pt: 'Buscar telas...', it: 'Cerca schermi...', ja: '画面を検索...', ko: '화면 검색...', zh: '搜索页面...' },
  'Copied': { de: 'Kopiert', es: 'Copiado', fr: 'Copié', ru: 'Скопировано', pt: 'Copiado', it: 'Copiato', ja: 'コピー済み', ko: '복사됨', zh: '已复制' },
  'Approve screen': { de: 'Screen freigeben', es: 'Aprobar pantalla', fr: 'Approuver l\'écran', ru: 'Утвердить экран', pt: 'Aprovar tela', it: 'Approva schermo', ja: '画面を承認', ko: '화면 승인', zh: '批准页面' },
  'Approved': { de: 'Freigegeben', es: 'Aprobado', fr: 'Approuvé', ru: 'Утвержден', pt: 'Aprovado', it: 'Approvato', ja: '承認済み', ko: '승인됨', zh: '已批准' },
  'Screens': { de: 'Screens', es: 'Pantallas', fr: 'Écrans', ru: 'Экраны', pt: 'Telas', it: 'Schermate', ja: '画面', ko: '화면', zh: '页面' },
  'All screens': { de: 'Alle Screens', es: 'Todas las pantallas', fr: 'Tous les écrans', ru: 'Все экраны', pt: 'Todas as telas', it: 'Tutte le schermate', ja: 'すべての画面', ko: '모든 화면', zh: '所有页面' },
  'Search screens...': { de: 'Screens suchen...', es: 'Buscar pantallas...', fr: 'Rechercher des écrans...', ru: 'Поиск экранов...', pt: 'Buscar telas...', it: 'Cerca schermate...', ja: '画面を検索...', ko: '화면 검색...', zh: '搜索页面...' },
  'Search components...': { de: 'Komponenten suchen...', es: 'Buscar componentes...', fr: 'Rechercher des composants...', ru: 'Поиск компонентов...', pt: 'Buscar componentes...', it: 'Cerca componenti...', ja: 'コンポーネントを検索...', ko: '컴포넌트 검색...', zh: '搜索组件...' },

  // Route bar
  'Role': { de: 'Rolle', es: 'Rol', fr: 'Rôle', ru: 'Роль', pt: 'Função', it: 'Ruolo', ja: 'ロール', ko: '역할', zh: '角色' },
  'State': { de: 'Zustand', es: 'Estado', fr: 'État', ru: 'Состояние', pt: 'Estado', it: 'Stato', ja: '状態', ko: '상태', zh: '状态' },
  'Theme': { de: 'Design', es: 'Tema', fr: 'Thème', ru: 'Тема', pt: 'Tema', it: 'Tema', ja: 'テーマ', ko: '테마', zh: '主题' },
  'Light': { de: 'Hell', es: 'Claro', fr: 'Clair', ru: 'Светлая', pt: 'Claro', it: 'Chiaro', ja: 'ライト', ko: '라이트', zh: '浅色' },
  'Dark': { de: 'Dunkel', es: 'Oscuro', fr: 'Sombre', ru: 'Тёмная', pt: 'Escuro', it: 'Scuro', ja: 'ダーク', ko: '다크', zh: '深色' },
  'Populated': { de: 'Gefüllt', es: 'Con datos', fr: 'Rempli', ru: 'Заполнен', pt: 'Preenchido', it: 'Compilato', ja: 'データあり', ko: '데이터 있음', zh: '有数据' },
  'Empty': { de: 'Leer', es: 'Vacío', fr: 'Vide', ru: 'Пустой', pt: 'Vazio', it: 'Vuoto', ja: '空の状態', ko: '빈 상태', zh: '空状态' },
  'Loading': { de: 'Laden', es: 'Cargando', fr: 'Chargement', ru: 'Загрузка', pt: 'Carregando', it: 'Caricamento', ja: '読み込み中', ko: '로딩 중', zh: '加载中' },
  'Error': { de: 'Fehler', es: 'Error', fr: 'Erreur', ru: 'Ошибка', pt: 'Erro', it: 'Errore', ja: 'エラー', ko: '오류', zh: '错误' },
  'Read-only': { de: 'Schreibgeschützt', es: 'Solo lectura', fr: 'Lecture seule', ru: 'Только чтение', pt: 'Somente leitura', it: 'Sola lettura', ja: '閲覧のみ', ko: '읽기 전용', zh: '只读' },
  'Components': { de: 'Komponenten', es: 'Componentes', fr: 'Composants', ru: 'Компоненты', pt: 'Componentes', it: 'Componenti', ja: 'コンポーネント', ko: '컴포넌트', zh: '组件' },
  'View as role': { de: 'Als Rolle ansehen', es: 'Ver como rol', fr: 'Voir en tant que rôle', ru: 'Роль просмотра', pt: 'Ver como função', it: 'Visualizza come ruolo', ja: 'ロール別表示', ko: '역할별 보기', zh: '按角色查看' },
  'Screen states': { de: 'Screen-Zustände', es: 'Estados de pantalla', fr: 'États de l\'écran', ru: 'Состояния экрана', pt: 'Estados da tela', it: 'Stati schermata', ja: '画面の状態', ko: '화면 상태', zh: '页面状态' },
  'Screen theme': { de: 'Screen-Design', es: 'Tema de pantalla', fr: 'Thème de l\'écran', ru: 'Тема экрана', pt: 'Tema da tela', it: 'Tema schermata', ja: '画面テーマ', ko: '화면 테마', zh: '页面主题' },
  'Variants': { de: 'Varianten', es: 'Variantes', fr: 'Variantes', ru: 'Варианты', pt: 'Variantes', it: 'Varianti', ja: 'バリアント', ko: '변형', zh: '方案' },
  'Split': { de: 'Split', es: 'Dividir', fr: 'Scinder', ru: 'Сплит', pt: 'Dividir', it: 'Dividi', ja: '分割', ko: '분할', zh: '对比' },
  'Current': { de: 'Aktuell', es: 'Actual', fr: 'Actuel', ru: 'Текущий', pt: 'Atual', it: 'Attuale', ja: '現在', ko: '현재', zh: '当前' },
  'Side-by-side': { de: 'Nebeneinander', es: 'Lado a lado', fr: 'Côte à côte', ru: 'Рядом', pt: 'Lado a lado', it: 'Fianco a fianco', ja: '並べて表示', ko: '나란히 보기', zh: '并排对比' },
  'Swipe': { de: 'Wischen', es: 'Deslizar', fr: 'Glisser', ru: 'Шторка', pt: 'Deslizar', it: 'Scorri', ja: 'スワイプ', ko: '스와이프', zh: '滑动对比' },
  'Open screen': { de: 'Screen öffnen', es: 'Abrir pantalla', fr: 'Ouvrir l\'écran', ru: 'Открыть экран', pt: 'Abrir tela', it: 'Apri schermo', ja: '画面を開く', ko: '화면 열기', zh: '打开页面' },
  'Reset': { de: 'Zurücksetzen', es: 'Restablecer', fr: 'Réinitialiser', ru: 'Сбросить', pt: 'Redefinir', it: 'Ripristina', ja: 'リセット', ko: '초기화', zh: '重置' },

  // Right Drawer Tabs & Filters
  'Screen': { de: 'Screen', es: 'Pantalla', fr: 'Écran', ru: 'Экран', pt: 'Tela', it: 'Schermo', ja: '画面', ko: '화면', zh: '当前页' },
  'All': { de: 'Alle', es: 'Todos', fr: 'Tous', ru: 'Все', pt: 'Todos', it: 'Tutti', ja: 'すべて', ko: '전체', zh: '全部' },
  'Spec': { de: 'Spez.', es: 'Espec.', fr: 'Spéc.', ru: 'Спека', pt: 'Espec.', it: 'Spec', ja: '仕様', ko: '명세', zh: '规格' },
  'Code': { de: 'Code', es: 'Código', fr: 'Code', ru: 'Код', pt: 'Código', it: 'Codice', ja: 'コード', ko: '코드', zh: '代码' },
  'In Work': { de: 'In Arbeit', es: 'En curso', fr: 'En cours', ru: 'В работе', pt: 'Em andamento', it: 'In corso', ja: '作業中', ko: '진행 중', zh: '进行中' },
  'To Review': { de: 'Zur Prüfung', es: 'Por revisar', fr: 'À revoir', ru: 'На проверке', pt: 'Para revisar', it: 'Da rivedere', ja: 'レビュー待ち', ko: '검토 대기', zh: '待评审' },
  'Resolved': { de: 'Erledigt', es: 'Resuelto', fr: 'Résolu', ru: 'Решено', pt: 'Resolvido', it: 'Risolto', ja: '解決済み', ko: '해결됨', zh: '已解决' },
  'Collapse': { de: 'Einklappen', es: 'Contraer', fr: 'Réduire', ru: 'Свернуть', pt: 'Recolher', it: 'Comprimi', ja: '折りたたむ', ko: '접기', zh: '收起' },
  'Expand': { de: 'Aufklappen', es: 'Expandir', fr: 'Développer', ru: 'Развернуть', pt: 'Expandir', it: 'Espandi', ja: '展開', ko: '펼치기', zh: '展开' },
  'Accept': { de: 'Akzeptieren', es: 'Aceptar', fr: 'Accepter', ru: 'Принять', pt: 'Aceitar', it: 'Accetta', ja: '承認', ko: '수락', zh: '接受' },
  '✓ Accept': { de: '✓ Akzeptieren', es: '✓ Aceptar', fr: '✓ Accepter', ru: '✓ Принять', pt: '✓ Aceitar', it: '✓ Accetta', ja: '✓ 承認', ko: '✓ 수락', zh: '✓ 接受' },
  'Accept & resolve': { de: 'Akzeptieren', es: 'Aceptar', fr: 'Accepter', ru: 'Принять', pt: 'Aceitar', it: 'Accetta', ja: '承認', ko: '수락', zh: '接受' },
  'Needs rework': { de: 'Überarbeiten', es: 'Requiere cambios', fr: 'À retravailler', ru: 'В доработку', pt: 'Precisa ajustes', it: 'Da rifare', ja: '修正が必要', ko: '수정 필요', zh: '需要返工' },
  'Write a reply...': { de: 'Antwort schreiben...', es: 'Escribir respuesta...', fr: 'Écrire une réponse...', ru: 'Написать ответ...', pt: 'Escrever resposta...', it: 'Scrivi una risposta...', ja: '返信を入力...', ko: '답글 작성...', zh: '写回复...' },
  'Leave a reply...': { de: 'Antwort schreiben...', es: 'Escribir respuesta...', fr: 'Écrire une réponse...', ru: 'Написать ответ...', pt: 'Escrever resposta...', it: 'Scrivi una risposta...', ja: '返信を入力...', ko: '답글 작성...', zh: '写回复...' },
  'send': { de: 'senden', es: 'enviar', fr: 'envoyer', ru: 'отправить', pt: 'enviar', it: 'invia', ja: '送信', ko: '전송', zh: '发送' },
  'Reply to quote...': { de: 'Auf Zitat antworten...', es: 'Responder a la cita...', fr: 'Répondre à la citation...', ru: 'Ответить на цитату...', pt: 'Responder à citação...', it: 'Rispondi alla citazione...', ja: '引用に返信...', ko: '인용에 답글...', zh: '回复引用...' },
  'Engineering details': { de: 'Technische Details', es: 'Detalles técnicos', fr: 'Détails techniques', ru: 'Инженерные детали', pt: 'Detalhes técnicos', it: 'Dettagli tecnici', ja: '技術詳細', ko: '엔지니어링 상세', zh: '技术详情' },
  'Original': { de: 'Original', es: 'Original', fr: 'Original', ru: 'Оригинал', pt: 'Original', it: 'Originale', ja: '原文', ko: '원문', zh: '原文' },
  'Distill': { de: 'Kürzen', es: 'Resumir', fr: 'Condenser', ru: 'Сжать', pt: 'Resumir', it: 'Sintetizza', ja: '要約', ko: '요약', zh: '精简' },
  'Summarize': { de: 'Zusammenfassen', es: 'Resumir', fr: 'Résumer', ru: 'Сводка', pt: 'Resumir', it: 'Riassumi', ja: '要約', ko: '요약', zh: '摘要' },
  'Plain view': { de: 'Klartext', es: 'Vista simple', fr: 'Vue simple', ru: 'Простыми словами', pt: 'Texto simples', it: 'Testo semplice', ja: '簡易表示', ko: '쉬운 보기', zh: '简洁视图' },
  'AI summary': { de: 'KI-Zusammenfassung', es: 'Resumen IA', fr: 'Résumé IA', ru: 'AI-сводка', pt: 'Resumo IA', it: 'Riepilogo IA', ja: 'AI要約', ko: 'AI 요약', zh: 'AI摘要' },
  'Refresh AI summary': { de: 'KI-Zusammenfassung aktualisieren', es: 'Actualizar resumen IA', fr: 'Actualiser résumé IA', ru: 'Обновить AI-сводку', pt: 'Atualizar resumo IA', it: 'Aggiorna riepilogo IA', ja: 'AI要約を更新', ko: 'AI 요약 새로고침', zh: '刷新AI摘要' },
  'Changes history': { de: 'Änderungsverlauf', es: 'Historial de cambios', fr: 'Historique des modifications', ru: 'История изменений', pt: 'Histórico de alterações', it: 'Cronologia modifiche', ja: '変更履歴', ko: '변경 이력', zh: '变更记录' },
  '+ Link': { de: '+ Verknüpfen', es: '+ Vincular', fr: '+ Lier', ru: '+ Привязать', pt: '+ Vincular', it: '+ Collega', ja: '+ リンク', ko: '+ 연결', zh: '+ 关联' },
  'Done': { de: 'Fertig', es: 'Listo', fr: 'Terminé', ru: 'Готово', pt: 'Concluído', it: 'Fatto', ja: '完了', ko: '완료', zh: '完成' },
  'edited': { de: 'bearbeitet', es: 'editado', fr: 'modifié', ru: 'изменено', pt: 'editado', it: 'modificato', ja: '編集済み', ko: '수정됨', zh: '已编辑' },
  'Edit': { de: 'Bearbeiten', es: 'Editar', fr: 'Modifier', ru: 'Изменить', pt: 'Editar', it: 'Modifica', ja: '編集', ko: '편집', zh: '编辑' },
  'Choose': { de: 'Wählen', es: 'Elegir', fr: 'Choisir', ru: 'Выбрать', pt: 'Escolher', it: 'Scegli', ja: '選択', ko: '선택', zh: '选择' },
  'Chosen': { de: 'Gewählt', es: 'Elegido', fr: 'Choisi', ru: 'Выбрано', pt: 'Escolhido', it: 'Scelto', ja: '選択済み', ko: '선택됨', zh: '已选' },
  'Preview': { de: 'Vorschau', es: 'Vista previa', fr: 'Aperçu', ru: 'Просмотр', pt: 'Prévia', it: 'Anteprima', ja: 'プレビュー', ko: '미리보기', zh: '预览' },
  'Not yet': { de: 'Noch nicht', es: 'Aún no', fr: 'Pas encore', ru: 'Ещё вернусь', pt: 'Ainda não', it: 'Non ancora', ja: 'あとで', ko: '나중에', zh: '稍后' },
  'Screen approved': { de: 'Screen freigegeben', es: 'Pantalla aprobada', fr: 'Écran approuvé', ru: 'Экран утверждён', pt: 'Tela aprovada', it: 'Schermata approvata', ja: '承認済み画面', ko: '승인된 화면', zh: '页面已批准' },
  'Next in review': { de: 'Nächster zur Prüfung', es: 'Siguiente en revisión', fr: 'Suivant à relire', ru: 'Следующий на проверке', pt: 'Próximo em revisão', it: 'Prossimo in revisione', ja: '次のレビューへ', ko: '다음 검토 항목', zh: '下一个待审' },
  'Action needed': { de: 'Aktion erforderlich', es: 'Acción requerida', fr: 'Action requise', ru: 'Нужно решение', pt: 'Ação necessária', it: 'Azione richiesta', ja: '対応が必要', ko: '조치 필요', zh: '需要处理' },
  'Original conversation': { de: 'Originalverlauf', es: 'Conversación original', fr: 'Conversation d\'origine', ru: 'Полная переписка', pt: 'Conversa original', it: 'Conversazione originale', ja: '元の会話', ko: '원본 대화', zh: '原始对话' },
  'Where': { de: 'Wo', es: 'Dónde', fr: 'Où', ru: 'Где', pt: 'Onde', it: 'Dove', ja: '場所', ko: '위치', zh: '位置' },
  'Before': { de: 'Vorher', es: 'Antes', fr: 'Avant', ru: 'До', pt: 'Antes', it: 'Prima', ja: '変更前', ko: '변경 전', zh: '修改前' },
  'After': { de: 'Nachher', es: 'Después', fr: 'Après', ru: 'После', pt: 'Depois', it: 'Dopo', ja: '変更後', ko: '변경 후', zh: '修改后' },
  'Why': { de: 'Warum', es: 'Por qué', fr: 'Pourquoi', ru: 'Зачем', pt: 'Por quê', it: 'Perché', ja: '理由', ko: '이유', zh: '原因' },
  'Summary': { de: 'Zusammenfassung', es: 'Resumen', fr: 'Résumé', ru: 'Сводка', pt: 'Resumo', it: 'Riepilogo', ja: '要約', ko: '요약', zh: '摘要' },
  'Problem & goal': { de: 'Problem & Ziel', es: 'Problema y objetivo', fr: 'Problème et objectif', ru: 'Задача и цель', pt: 'Problema e objetivo', it: 'Problema e obiettivo', ja: '課題と目的', ko: '문제 및 목표', zh: '问题与目标' },
  'Decision & changes': { de: 'Entscheidung & Änderungen', es: 'Decisión y cambios', fr: 'Décision et changements', ru: 'Решения и правки', pt: 'Decisão e alterações', it: 'Decisione e modifiche', ja: '決定と変更', ko: '결정 및 변경사항', zh: '决策与变更' },
  'Options': { de: 'Optionen', es: 'Opciones', fr: 'Options', ru: 'Варианты', pt: 'Opções', it: 'Opzioni', ja: '選択肢', ko: '옵션', zh: '选项' },
  'Latest step': { de: 'Letzter Schritt', es: 'Último paso', fr: 'Dernière étape', ru: 'Последний шаг', pt: 'Último passo', it: 'Ultimo passo', ja: '最新ステップ', ko: '최근 단계', zh: '最新进展' },
  'Active options (In Work):': { de: 'Aktive Optionen (In Arbeit):', es: 'Opciones activas (En curso):', fr: 'Options actives (En cours) :', ru: 'Активные варианты (В работе):', pt: 'Opções ativas (Em andamento):', it: 'Opzioni attive (In corso):', ja: '進行中の選択肢:', ko: '진행 중인 옵션:', zh: '进行中的方案：' },
  'Choose an option (moves to In Work):': { de: 'Option wählen (wechselt zu In Arbeit):', es: 'Elige una opción (pasa a En curso):', fr: 'Choisir une option (passe En cours) :', ru: 'Выбери вариант (перейдет в работу):', pt: 'Escolha uma opção (vai para Em andamento):', it: 'Scegli un\'opzione (passa In corso):', ja: '選択肢を選ぶ（作業中へ移動）:', ko: '옵션 선택 (진행 중으로 이동):', zh: '选择方案（转为进行中）：' },
  'Approve': { de: 'Freigeben', es: 'Aprobar', fr: 'Approuver', ru: 'Утвердить', pt: 'Aprovar', it: 'Approva', ja: '承認', ko: '승인', zh: '批准' },
  'screen': { de: 'Screen', es: 'pantalla', fr: 'écran', ru: 'экран', pt: 'tela', it: 'schermo', ja: '画面', ko: '화면', zh: '页面' },
  'Unreviewed': { de: 'Ungeprüft', es: 'Sin revisar', fr: 'Non vérifié', ru: 'Не проверено', pt: 'Não revisado', it: 'Non verificato', ja: '未確認', ko: '미검토', zh: '未评审' },
  'Brief note': { de: 'Kurznotiz', es: 'Nota breve', fr: 'Note courte', ru: 'Заметка', pt: 'Nota breve', it: 'Nota breve', ja: 'メモ', ko: '간단 메모', zh: '简注' },
  'No comments on this screen yet.': { de: 'Noch keine Kommentare auf diesem Screen.', es: 'Aún no hay comentarios en esta pantalla.', fr: 'Aucun commentaire sur cet écran.', ru: 'На этом экране пока нет комментариев.', pt: 'Ainda não há comentários nesta tela.', it: 'Nessun commento su questa schermata.', ja: 'この画面にはまだコメントがありません。', ko: '이 화면에는 아직 댓글이 없습니다.', zh: '此页面暂无评论。' },
  'Press C and click or drag on the screen to leave a note.': { de: 'Drücke C und klicke oder ziehe auf dem Screen für eine Notiz.', es: 'Pulsa C y haz clic o arrastra en la pantalla para dejar una nota.', fr: 'Appuyez sur C et cliquez ou glissez sur l\'écran pour noter.', ru: 'Нажми C и кликни или выдели область на экране для заметки.', pt: 'Pressione C e clique ou arraste na tela para deixar uma nota.', it: 'Premi C e clicca o trascina sullo schermo per lasciare una nota.', ja: 'C を押して画面をクリックまたはドラッグしてメモを追加。', ko: 'C를 누르고 화면을 클릭하거나 드래그해 메모를 남기세요.', zh: '按 C 并在页面上点击或拖拽即可添加评论。' },

  // Thinrule Score
  'Healthy': { de: 'Gesund', es: 'Saludable', fr: 'Sain', ru: 'Отлично', pt: 'Saudável', it: 'Ottimo', ja: '良好', ko: '양호', zh: '健康' },
  'Needs tuning': { de: 'Feinschliff nötig', es: 'Requiere ajuste', fr: 'À affiner', ru: 'Нужна доработка', pt: 'Precisa ajuste', it: 'Da rifinire', ja: '調整が必要', ko: '조정 필요', zh: '需要优化' },
  'Attention needed': { de: 'Achtung erforderlich', es: 'Requiere atención', fr: 'Attention requise', ru: 'Требует внимания', pt: 'Requer atenção', it: 'Richiede attenzione', ja: '要注意', ko: '주의 필요', zh: '需要关注' },
  'Baseline': { de: 'Basiswert', es: 'Línea base', fr: 'Référence', ru: 'Базовый срез', pt: 'Referência', it: 'Baseline', ja: 'ベースライン', ko: '기준선', zh: '基准快照' },
  'UX States': { de: 'UX-Zustände', es: 'Estados UX', fr: 'États UX', ru: 'UX-состояния', pt: 'Estados UX', it: 'Stati UX', ja: 'UX状態', ko: 'UX 상태', zh: 'UX 状态' },
  'Design System': { de: 'Design-System', es: 'Sistema de diseño', fr: 'Design System', ru: 'Дизайн-система', pt: 'Design System', it: 'Design System', ja: 'デザインシステム', ko: '디자인 시스템', zh: '设计系统' },
  'Bundle & Speed': { de: 'Bundle & Tempo', es: 'Bundle y velocidad', fr: 'Bundle et vitesse', ru: 'Бандл и скорость', pt: 'Bundle e velocidade', it: 'Bundle e velocità', ja: 'バンドルと速度', ko: '번들 및 속도', zh: '包体与速度' },
  'Runtime Health': { de: 'Laufzeit-Status', es: 'Salud en ejecución', fr: 'Santé runtime', ru: 'Стабильность', pt: 'Saúde runtime', it: 'Salute runtime', ja: 'ランタイム健全性', ko: '런타임 안정성', zh: '运行稳定性' },
  'Copy MCP report': { de: 'MCP-Bericht kopieren', es: 'Copiar informe MCP', fr: 'Copier rapport MCP', ru: 'Репорт для MCP', pt: 'Copiar relatório MCP', it: 'Copia report MCP', ja: 'MCPレポートをコピー', ko: 'MCP 리포트 복사', zh: '复制 MCP 报告' },
  'Snapshot': { de: 'Snapshot', es: 'Instantánea', fr: 'Capture', ru: 'Срез', pt: 'Snapshot', it: 'Snapshot', ja: 'スナップショット', ko: '스냅샷', zh: '快照' },
  'Snapshot history (Before / After)': { de: 'Verlauf (Vorher / Nachher)', es: 'Historial (Antes / Después)', fr: 'Historique (Avant / Après)', ru: 'История срезов (До / После)', pt: 'Histórico (Antes / Depois)', it: 'Cronologia (Prima / Dopo)', ja: 'スナップショット履歴 (前後)', ko: '스냅샷 기록 (전/후)', zh: '快照历史 (优化前后)' },
  'All 4 objective quality axes are healthy': { de: 'Alle 4 Qualitätsachsen sind im grünen Bereich', es: 'Los 4 ejes de calidad están saludables', fr: 'Les 4 axes de qualité sont au vert', ru: 'Все 4 объективные оси качества в норме', pt: 'Todos os 4 eixos de qualidade estão saudáveis', it: 'Tutti e 4 gli assi di qualità sono sani', ja: '4つの品質指標はすべて良好です', ko: '4가지 품질 지표가 모두 양호합니다', zh: '全部 4 项质量指标均健康' },
  'States OK': { de: 'Zustände OK', es: 'Estados OK', fr: 'États OK', ru: 'Состояния OK', pt: 'Estados OK', it: 'Stati OK', ja: '状態 OK', ko: '상태 양호', zh: '状态完整' },

  // Brain & Patterns
  'Benchmarks:': { de: 'Referenzen:', es: 'Referencias:', fr: 'Références :', ru: 'Эталоны:', pt: 'Referências:', it: 'Riferimenti:', ja: 'ベンチマーク:', ko: '벤치마크:', zh: '行业标杆:' },
  'Market benchmark checklist': { de: 'Marktstandard-Checkliste', es: 'Lista de referencias', fr: 'Checklist de référence', ru: 'Рекомендации по эталонам', pt: 'Checklist de referência', it: 'Checklist di riferimento', ja: 'ベンチマークチェックリスト', ko: '벤치마크 체크리스트', zh: '标杆检查清单' },
  'Select recommendations above': { de: 'Empfehlungen oben wählen', es: 'Selecciona recomendaciones arriba', fr: 'Sélectionnez des points ci-dessus', ru: 'Отметь рекомендации выше', pt: 'Selecione recomendações acima', it: 'Seleziona consigli sopra', ja: '上の提案を選択してください', ko: '위 추천 항목을 선택하세요', zh: '请在上方勾选建议' },
  'Optional note for the agent...': { de: 'Optionale Notiz für den Agenten...', es: 'Nota opcional para el agente...', fr: 'Note optionnelle pour l\'agent...', ru: 'Короткое уточнение (необязательно)...', pt: 'Nota opcional para o agente...', it: 'Nota opzionale per l\'agente...', ja: 'エージェントへの補足（任意）...', ko: '에이전트 참고 메모(선택)...', zh: '给 Agent 的补充说明（可选）...' },
  'Clear': { de: 'Leeren', es: 'Limpiar', fr: 'Effacer', ru: 'Сброс', pt: 'Limpar', it: 'Pulisci', ja: 'クリア', ko: '초기화', zh: '清除' },
  'Send benchmarks to MCP agents': { de: 'Referenzen an MCP-Agenten senden', es: 'Enviar referencias a agentes MCP', fr: 'Envoyer les références aux agents MCP', ru: 'Передавать эталоны агенту через MCP', pt: 'Enviar referências aos agentes MCP', it: 'Invia riferimenti agli agenti MCP', ja: 'MCPエージェントに基準を送信', ko: 'MCP 에이전트에 벤치마크 전달', zh: '通过 MCP 向 Agent 传递标杆' },
  'ON: agents receive class benchmarks on all project threads.': { de: 'EIN: Agenten erhalten Branchenstandards in allen Projekt-Threads.', es: 'ACTIVO: los agentes reciben referencias en todos los hilos.', fr: 'ACTIF : les agents reçoivent les standards dans tous les fils.', ru: 'ВКЛ: агент сверяет все правки проекта с эталонами класса.', pt: 'ATIVO: agentes recebem referências em todas as threads.', it: 'ATTIVO: gli agenti ricevono riferimenti in tutti i thread.', ja: 'ON: すべてのスレッドで業界基準がエージェントに渡されます。', ko: '켜짐: 모든 프로젝트 스레드에 클래스 벤치마크가 전달됩니다.', zh: '开启：Agent 在本项目所有线程中自动参考行业标杆。' },
  'OFF: agents work without market benchmark guidance.': { de: 'AUS: Agenten arbeiten ohne Marktstandard-Hinweise.', es: 'INACTIVO: los agentes trabajan sin guía de referencias.', fr: 'INACTIF : les agents travaillent sans guide de référence.', ru: 'ВЫКЛ: агент работает без рыночных ориентиров.', pt: 'INATIVO: agentes trabalham sem referências de mercado.', it: 'DISATTIVO: gli agenti lavorano senza riferimenti di mercato.', ja: 'OFF: 業界基準なしでエージェントが作業します。', ko: '꺼짐: 벤치마크 가이드 없이 에이전트가 작업합니다.', zh: '关闭：Agent 在无行业标杆提示下工作。' },
  'Overview & Dashboard': { de: 'Übersicht & Dashboard', es: 'Resumen y panel', fr: 'Vue d\'ensemble', ru: 'Обзор и дашборд', pt: 'Visão geral e painel', it: 'Panoramica e dashboard', ja: '概要・ダッシュボード', ko: '개요 및 대시보드', zh: '概览与仪表盘' },
  'Table & Registry': { de: 'Tabelle & Register', es: 'Tabla y registro', fr: 'Tableau et registre', ru: 'Таблица и реестр', pt: 'Tabela e registro', it: 'Tabella e registro', ja: 'テーブル・一覧', ko: '테이블 및 목록', zh: '表格与列表' },
  'Detail & Dossier': { de: 'Detail & Akte', es: 'Detalle y ficha', fr: 'Détail et dossier', ru: 'Карточка и досье', pt: 'Detalhe e dossiê', it: 'Dettaglio e scheda', ja: '詳細・ドシエ', ko: '상세 및 프로필', zh: '详情与档案' },
  'Document & Reader': { de: 'Dokument & Viewer', es: 'Documento y visor', fr: 'Document et lecteur', ru: 'Документы и просмотрщик', pt: 'Documento e leitor', it: 'Documento e lettore', ja: 'ドキュメント・ビューア', ko: '문서 및 뷰어', zh: '文档与阅读器' },
  'Activity & Audit Log': { de: 'Aktivität & Protokoll', es: 'Actividad y registro', fr: 'Activité et journal', ru: 'Лента событий и аудит', pt: 'Atividade e auditoria', it: 'Attività e log', ja: 'アクティビティログ', ko: '활동 및 감사 로그', zh: '动态与审计日志' },
  'Form & Onboarding': { de: 'Formular & Onboarding', es: 'Formulario y alta', fr: 'Formulaire et accueil', ru: 'Форма и онбординг', pt: 'Formulário e entrada', it: 'Modulo e onboarding', ja: 'フォーム・オンボーディング', ko: '폼 및 온보딩', zh: '表单与引导' },
  'Settings & Access': { de: 'Einstellungen & Zugriff', es: 'Ajustes y acceso', fr: 'Paramètres et accès', ru: 'Настройки и доступы', pt: 'Configurações e acesso', it: 'Impostazioni e accesso', ja: '設定・アクセス権', ko: '설정 및 권한', zh: '设置与权限' },
  'Catalog & Storefront': { de: 'Katalog & Storefront', es: 'Catálogo y tienda', fr: 'Catalogue et vitrine', ru: 'Каталог и витрина', pt: 'Catálogo e vitrine', it: 'Catalogo e vetrina', ja: 'カタログ・ストアフロント', ko: '카탈로그 및 스토어프론트', zh: '目录与商店' },

  // Dock, Popovers, Modals, Language & Theme Switcher
  'Appearance': { de: 'Darstellung', es: 'Apariencia', fr: 'Apparence', ru: 'Оформление', pt: 'Aparência', it: 'Aspetto', ja: '外観', ko: '화면 모드', zh: '外观' },
  'Board theme': { de: 'Board-Theme', es: 'Tema del tablero', fr: 'Thème du tableau', ru: 'Тема доски', pt: 'Tema do painel', it: 'Tema board', ja: 'ボードテーマ', ko: '보드 테마', zh: '看板主题' },
  'Default': { de: 'Standard', es: 'Predeterminado', fr: 'Par défaut', ru: 'Базовая', pt: 'Padrão', it: 'Predefinito', ja: '標準', ko: '기본', zh: '默认' },
  'Interface language': { de: 'Oberflächensprache', es: 'Idioma de la interfaz', fr: 'Langue de l\'interface', ru: 'Язык интерфейса', pt: 'Idioma da interface', it: 'Lingua interfaccia', ja: '表示言語', ko: '인터페이스 언어', zh: '界面语言' },
  'Show hotkeys': { de: 'Tastenkürzel zeigen', es: 'Mostrar atajos', fr: 'Afficher les raccourcis', ru: 'Показать хоткеи', pt: 'Mostrar atalhos', it: 'Mostra scorciatoie', ja: 'ショートカット表示', ko: '단축키 표시', zh: '显示快捷键' },
  'Show key badges above buttons': { de: 'Tasten über Schaltflächen zeigen', es: 'Mostrar teclas sobre botones', fr: 'Afficher les touches au-dessus', ru: 'Буквы клавиш над кнопками', pt: 'Mostrar teclas acima dos botões', it: 'Mostra tasti sopra i pulsanti', ja: 'ボタン上にキーを表示', ko: '버튼 위에 키 표시', zh: '在按钮上方显示键位' },
  'Keyboard shortcuts': { de: 'Tastenkürzel', es: 'Atajos de teclado', fr: 'Raccourcis clavier', ru: 'Горячие клавиши', pt: 'Atalhos de teclado', it: 'Scorciatoie da tastiera', ja: 'キーボードショートカット', ko: '키보드 단축키', zh: '快捷键' },
  'Interact mode': { de: 'Interaktionsmodus', es: 'Modo interactuar', fr: 'Mode interaction', ru: 'Режим кликов', pt: 'Modo interagir', it: 'Modalità interazione', ja: '操作モード', ko: '상호작용 모드', zh: '交互模式' },
  'Clean view (hide pins)': { de: 'Freie Ansicht (Pins aus)', es: 'Vista limpia (sin pines)', fr: 'Vue épurée (sans épingles)', ru: 'Чистый просмотр (без пинов)', pt: 'Visão limpa (sem pins)', it: 'Vista pulita (senza pin)', ja: 'クリーン表示（ピン非表示）', ko: '클린 뷰 (핀 숨김)', zh: '纯净视图（隐藏图钉）' },
  'Pin comment': { de: 'Kommentar anpinnen', es: 'Fijar comentario', fr: 'Épingler un commentaire', ru: 'Поставить пин', pt: 'Fixar comentário', it: 'Fissa commento', ja: 'コメントをピン留め', ko: '댓글 핀 추가', zh: '添加图钉评论' },
  'Fullscreen canvas': { de: 'Vollbild-Canvas', es: 'Lienzo completo', fr: 'Canevas plein écran', ru: 'Полный экран', pt: 'Tela cheia', it: 'Schermo intero', ja: 'フルスクリーン', ko: '전체 화면', zh: '全屏画布' },
  'Back to map': { de: 'Zurück zur Karte', es: 'Volver al mapa', fr: 'Retour à la carte', ru: 'Назад на карту', pt: 'Voltar ao mapa', it: 'Torna alla mappa', ja: 'マップに戻る', ko: '지도로 돌아가기', zh: '返回总览图' },
  'Fault log': { de: 'Fehlerprotokoll', es: 'Registro de fallos', fr: 'Journal des erreurs', ru: 'Журнал сбоев', pt: 'Registro de falhas', it: 'Registro errori', ja: '障害ログ', ko: '오류 로그', zh: '故障日志' },
  'Agent access (MCP)': { de: 'Agent-Zugang (MCP)', es: 'Acceso para agentes (MCP)', fr: 'Accès agents (MCP)', ru: 'Доступ для агентов (MCP)', pt: 'Acesso de agentes (MCP)', it: 'Accesso agenti (MCP)', ja: 'エージェント接続 (MCP)', ko: '에이전트 연결 (MCP)', zh: 'Agent 接入 (MCP)' },
  'Sign out': { de: 'Abmelden', es: 'Cerrar sesión', fr: 'Déconnexion', ru: 'Выйти', pt: 'Sair', it: 'Esci', ja: 'サインアウト', ko: '로그아웃', zh: '退出登录' },
  'Reload': { de: 'Neu laden', es: 'Recargar', fr: 'Recharger', ru: 'Обновить', pt: 'Recarregar', it: 'Ricarica', ja: '再読み込み', ko: '새로고침', zh: '刷新' },
  'Live': { de: 'Live', es: 'En vivo', fr: 'En ligne', ru: 'В проде', pt: 'No ar', it: 'Live', ja: '本番', ko: '라이브', zh: '线上' },
  'Feature spec': { de: 'Feature-Spezifikation', es: 'Especificación', fr: 'Spécification', ru: 'Спецификация', pt: 'Especificação', it: 'Specifica', ja: '機能仕様', ko: '기능 명세', zh: '功能规格' },
  'Screen spec': { de: 'Screen-Spezifikation', es: 'Espec. de pantalla', fr: 'Spéc. d\'écran', ru: 'Спека экрана', pt: 'Espec. da tela', it: 'Specifica schermo', ja: '画面仕様', ko: '화면 명세', zh: '页面规格' },
  'Goal': { de: 'Ziel', es: 'Objetivo', fr: 'Objectif', ru: 'Цель', pt: 'Objetivo', it: 'Obiettivo', ja: '目的', ko: '목표', zh: '目标' },
  'Audience': { de: 'Zielgruppe', es: 'Audiencia', fr: 'Audience', ru: 'Аудитория', pt: 'Público', it: 'Pubblico', ja: '対象ユーザー', ko: '대상 사용자', zh: '目标用户' },
  'Open screen link': { de: 'Screen-Link öffnen', es: 'Abrir enlace', fr: 'Ouvrir le lien', ru: 'Открыть ссылку', pt: 'Abrir link', it: 'Apri link', ja: 'リンクを開く', ko: '링크 열기', zh: '打开链接' },
  'Copy screen link': { de: 'Screen-Link kopieren', es: 'Copiar enlace de pantalla', fr: 'Copier le lien de l\'écran', ru: 'Скопировать ссылку на экран', pt: 'Copiar link da tela', it: 'Copia link schermata', ja: '画面リンクをコピー', ko: '화면 링크 복사', zh: '复制页面链接' },
  'Leave a comment here': { de: 'Hier kommentieren', es: 'Comentar aquí', fr: 'Commenter ici', ru: 'Оставить комментарий здесь', pt: 'Comentar aqui', it: 'Commenta qui', ja: 'ここにコメント', ko: '여기에 댓글 남기기', zh: '在此添加评论' },
  'No threads on this screen yet.': { de: 'Noch keine Threads auf diesem Screen.', es: 'Aún no hay hilos en esta pantalla.', fr: 'Aucun fil sur cet écran.', ru: 'На этом экране пока нет тредов.', pt: 'Nenhuma thread nesta tela ainda.', it: 'Nessun thread su questa schermata.', ja: 'この画面にはまだスレッドがありません。', ko: '이 화면에는 아직 스레드가 없습니다.', zh: '此页面暂无评论线程。' },
  'Share links': { de: 'Links teilen', es: 'Compartir enlaces', fr: 'Partager les liens', ru: 'Поделиться ссылкой', pt: 'Compartilhar links', it: 'Condividi link', ja: 'リンクを共有', ko: '링크 공유', zh: '分享链接' },
  'Demo link': { de: 'Demo-Link', es: 'Enlace demo', fr: 'Lien démo', ru: 'Демо-ссылка', pt: 'Link demo', it: 'Link demo', ja: 'デモリンク', ko: '데모 링크', zh: '演示链接' },
  'Enable demo link': { de: 'Demo-Link aktivieren', es: 'Activar enlace demo', fr: 'Activer le lien démo', ru: 'Включить демо-ссылку', pt: 'Ativar link demo', it: 'Attiva link demo', ja: 'デモリンクを有効化', ko: '데모 링크 켜기', zh: '启用演示链接' },
  'Undo': { de: 'Rückgängig', es: 'Deshacer', fr: 'Annuler', ru: 'Отменить', pt: 'Desfazer', it: 'Annulla', ja: '元に戻す', ko: '실행 취소', zh: '撤销' },
  'Close': { de: 'Schließen', es: 'Cerrar', fr: 'Fermer', ru: 'Закрыть', pt: 'Fechar', it: 'Chiudi', ja: '閉じる', ko: '닫기', zh: '关闭' },
  'Hardware key': { de: 'Hardware-Taste', es: 'Tecla hardware', fr: 'Touche matérielle', ru: 'Аппаратная кнопка', pt: 'Tecla física', it: 'Tasto hardware', ja: 'ハードウェアキー', ko: '하드웨어 키', zh: '硬件按键' },
  'Orange': { de: 'Orange', es: 'Naranja', fr: 'Orange', ru: 'Оранжевый', pt: 'Laranja', it: 'Arancione', ja: 'オレンジ', ko: '오렌지', zh: '橙色' },
  'Cyan': { de: 'Cyan', es: 'Cian', fr: 'Cyan', ru: 'Голубой', pt: 'Ciano', it: 'Ciano', ja: 'シアン', ko: '시안', zh: '青色' },
  'Hardware sound': { de: 'Taktiler Klang', es: 'Sonido táctil', fr: 'Son tactile', ru: 'Тактильный звук', pt: 'Som tátil', it: 'Suono tattile', ja: 'タクタイル音', ko: '촉각 사운드', zh: '触感音效' },
  'Sound Tuner': { de: 'Klang-Tuner', es: 'Sintonizador', fr: 'Tuner audio', ru: 'Звук и тюнер', pt: 'Ajuste de som', it: 'Tuner audio', ja: 'サウンド調整', ko: '사운드 튜너', zh: '音效调音台' },
  'Typography': { de: 'Typografie', es: 'Tipografía', fr: 'Typographie', ru: 'Типографика', pt: 'Tipografia', it: 'Tipografia', ja: 'タイポグラフィ', ko: '타이포그래피', zh: '字体排版' },
  'Dot-Matrix OLED Numerals': { de: 'Dot-Matrix OLED-Ziffern', es: 'Números OLED Dot-Matrix', fr: 'Chiffres OLED Dot-Matrix', ru: 'Точечные цифры OLED (Doto)', pt: 'Números OLED Dot-Matrix', it: 'Numeri OLED Dot-Matrix', ja: 'ドットマトリクス OLED 数字', ko: '도트 매트릭스 OLED 숫자', zh: '点阵 OLED 数字' },
  'Cycle role': { de: 'Rolle wechseln', es: 'Cambiar rol', fr: 'Changer de rôle', ru: 'Переключить роль', pt: 'Alternar função', it: 'Cambia ruolo', ja: 'ロール切替', ko: '역할 전환', zh: '切换角色' },
  'Cycle screen state': { de: 'Zustand wechseln', es: 'Cambiar estado', fr: 'Changer d\'état', ru: 'Состояние экрана', pt: 'Alternar estado', it: 'Cambia stato', ja: '画面状態切替', ko: '화면 상태 전환', zh: '切换页面状态' },
  'Screen theme (Light/Dark)': { de: 'Screen-Theme (Hell/Dunkel)', es: 'Tema pantalla (Claro/Oscuro)', fr: 'Thème écran (Clair/Sombre)', ru: 'Тема экрана (Светлая/Темная)', pt: 'Tema da tela (Claro/Escuro)', it: 'Tema schermata (Chiaro/Scuro)', ja: '画面テーマ (ライト/ダーク)', ko: '화면 테마 (라이트/다크)', zh: '页面主题 (浅色/深色)' },
  'Board chrome (Light/Dark)': { de: 'Board-Theme (Hell/Dunkel)', es: 'Tema tablero (Claro/Oscuro)', fr: 'Thème tableau (Clair/Sombre)', ru: 'Тема доски (Светлая/Темная)', pt: 'Tema do painel (Claro/Escuro)', it: 'Tema board (Chiaro/Scuro)', ja: 'ボード外観 (ライト/ダーク)', ko: '보드 크롬 (라이트/다크)', zh: '看板外观 (浅色/深色)' },
  'Mechanical switches': { de: 'Mechanische Switches', es: 'Switches mecánicos', fr: 'Switchs mécaniques', ru: 'Механические свитчи', pt: 'Switches mecânicos', it: 'Switch meccanici', ja: 'メカニカルスイッチ', ko: '기계식 스위치', zh: '机械轴体' },
  'Rotary wheels & detents': { de: 'Drehräder & Raster', es: 'Ruedas y clics', fr: 'Molettes et crans', ru: 'Колеса и щелчки', pt: 'Rodas e cliques', it: 'Ghiere e scatti', ja: 'ロータリー・クリック', ko: '로터리 휠 및 클릭', zh: '旋钮与棘轮刻度' },
  'Volume': { de: 'Lautstärke', es: 'Volumen', fr: 'Volume', ru: 'Громкость', pt: 'Volume', it: 'Volume', ja: '音量', ko: '볼륨', zh: '音量' },
  'Safe spin': { de: 'Dreh-Test', es: 'Giro de prueba', fr: 'Test molette', ru: 'Крутануть', pt: 'Teste de giro', it: 'Giro di prova', ja: 'スピン試聴', ko: '다이얼 회전', zh: '旋转试听' },
  'Toggle': { de: 'Schalter', es: 'Interruptor', fr: 'Bascule', ru: 'Тумблер', pt: 'Alternar', it: 'Interruttore', ja: 'トグル', ko: '토글', zh: '开关' },
  'Pin shutter': { de: 'Pin-Klick', es: 'Clic de pin', fr: 'Déclencheur pin', ru: 'Затвор пина', pt: 'Clique do pin', it: 'Scatto pin', ja: 'ピンシャッター', ko: '핀 셔터', zh: '图钉快门' },
  'Copy latch': { de: 'Kopier-Klick', es: 'Clic copiar', fr: 'Clic copie', ru: 'Щелчок копии', pt: 'Trava cópia', it: 'Scatto copia', ja: 'コピーラッチ', ko: '복사 래치', zh: '复制卡扣' },
  'Auto': { de: 'Auto', es: 'Auto', fr: 'Auto', ru: 'Авто', pt: 'Auto', it: 'Auto', ja: '自動', ko: '자동', zh: '自动' },
  'Muted (M)': { de: 'Stumm (M)', es: 'Silenciado (M)', fr: 'Muet (M)', ru: 'Выкл (M)', pt: 'Mudo (M)', it: 'Muto (M)', ja: 'ミュート (M)', ko: '음소거 (M)', zh: '已静音 (M)' },
  'Hardware sound ON / Mute': { de: 'Taktiler Klang EIN / Stumm', es: 'Sonido táctil ON / Silencio', fr: 'Son tactile ON / Muet', ru: 'Тактильный звук Вкл / Выкл', pt: 'Som tátil ON / Mudo', it: 'Suono tattile ON / Muto', ja: 'タクタイル音 ON / ミュート', ko: '촉각 사운드 켜기/음소거', zh: '触感音效 开/静音' },
  'Zoom / Reset': { de: 'Zoom / Reset', es: 'Zoom / Restablecer', fr: 'Zoom / Réinit.', ru: 'Зум / Сброс', pt: 'Zoom / Redefinir', it: 'Zoom / Reset', ja: 'ズーム / リセット', ko: '확대 / 초기화', zh: '缩放 / 重置' },
  'Compare Before / A⇄B': { de: 'Vergleich Vorher / A⇄B', es: 'Comparar Antes / A⇄B', fr: 'Comparer Avant / A⇄B', ru: 'Сравнение До / A⇄B', pt: 'Comparar Antes / A⇄B', it: 'Confronta Prima / A⇄B', ja: '比較 前後 / A⇄B', ko: '비교 전후 / A⇄B', zh: '对比 前后 / A⇄B' },
  'User story (CC)': { de: 'User Story (CC)', es: 'Historia (CC)', fr: 'User story (CC)', ru: 'Сценарий (CC)', pt: 'História (CC)', it: 'User story (CC)', ja: 'ユーザーストーリー (CC)', ko: '유저 스토리 (CC)', zh: '用户故事 (CC)' },
  'Variants A / B / C': { de: 'Varianten A / B / C', es: 'Variantes A / B / C', fr: 'Variantes A / B / C', ru: 'Варианты A / B / C', pt: 'Variantes A / B / C', it: 'Varianti A / B / C', ja: '案 A / B / C', ko: '시안 A / B / C', zh: '方案 A / B / C' },
  'Left / Right panel': { de: 'Linkes / Rechtes Panel', es: 'Panel izq. / der.', fr: 'Panneau gauche / droite', ru: 'Левая / правая панель', pt: 'Painel esq. / dir.', it: 'Pannello sx / dx', ja: '左右パネル', ko: '좌우 패널', zh: '左/右面板' },
  'Prev / Next screen': { de: 'Vorh. / Nächster Screen', es: 'Pantalla ant. / sig.', fr: 'Écran préc. / suiv.', ru: 'Пред. / след. экран', pt: 'Tela ant. / próx.', it: 'Schermata prec. / succ.', ja: '前 / 次の画面', ko: '이전 / 다음 화면', zh: '上一页 / 下一页' },
  'Technical overview': { de: 'Technischer Überblick', es: 'Resumen técnico', fr: 'Aperçu technique', ru: 'Технический обзор', pt: 'Visão técnica', it: 'Panoramica tecnica', ja: '技術概要', ko: '기술 개요', zh: '技术概览' },
  'Owned files': { de: 'Zugehörige Dateien', es: 'Archivos propios', fr: 'Fichiers dédiés', ru: 'Файлы экрана', pt: 'Arquivos do módulo', it: 'File del modulo', ja: '担当ファイル', ko: '관련 파일', zh: '所属文件' },
  'Release history': { de: 'Release-Verlauf', es: 'Historial de versiones', fr: 'Historique des versions', ru: 'История сборок', pt: 'Histórico de versões', it: 'Cronologia rilasci', ja: 'リリース履歴', ko: '릴리스 기록', zh: '发布记录' },
  'Build preview': { de: 'Vorschau bauen', es: 'Crear vista previa', fr: 'Créer un aperçu', ru: 'Собрать в тест', pt: 'Criar prévia', it: 'Crea anteprima', ja: 'プレビュー作成', ko: '미리보기 생성', zh: '生成预览' },
  'Apply to product': { de: 'Im Produkt anwenden', es: 'Aplicar al producto', fr: 'Appliquer au produit', ru: 'Сразу в продукт', pt: 'Aplicar no produto', it: 'Applica al prodotto', ja: '本番に適用', ko: '제품에 바로 적용', zh: '直接应用到产品' },
  'Promote to product': { de: 'Ins Produkt übernehmen', es: 'Promover a producto', fr: 'Passer en produit', ru: 'Выкатить в продукт', pt: 'Promover para produto', it: 'Promuovi in prodotto', ja: '本番へ反映', ko: '제품에 반영', zh: '发布到产品' },
  'Discard preview': { de: 'Vorschau verwerfen', es: 'Descartar vista previa', fr: 'Abandonner l\'aperçu', ru: 'Удалить тест', pt: 'Descartar prévia', it: 'Scarta anteprima', ja: 'プレビューを破棄', ko: '미리보기 삭제', zh: '丢弃预览' },
  'Preview mode (Variant B)': { de: 'Vorschaumodus (Variante B)', es: 'Modo vista previa (Variante B)', fr: 'Mode aperçu (Variante B)', ru: 'Режим теста (Вариант B)', pt: 'Modo prévia (Variante B)', it: 'Modalità anteprima (Variante B)', ja: 'プレビューモード (案B)', ko: '미리보기 모드 (안 B)', zh: '预览模式（方案 B）' },
  'Preview ready to promote': { de: 'Vorschau bereit zur Übernahme', es: 'Vista previa lista para promover', fr: 'Aperçu prêt à passer en produit', ru: 'Тест готов к выкатке', pt: 'Prévia pronta para promover', it: 'Anteprima pronta per il rilascio', ja: '本番反映の準備完了', ko: '제품 반영 준비 완료', zh: '预览已就绪可发布' },
  'Promoting to product': { de: 'Übernahme ins Produkt', es: 'Promoviendo al producto', fr: 'Passage en produit', ru: 'Перенос в продукт', pt: 'Promovendo para produto', it: 'Promozione in prodotto', ja: '本番へ反映中', ko: '제품 반영 중', zh: '正在发布到产品' },
  'Preview · sandbox': { de: 'Vorschau · Sandbox', es: 'Vista previa · Sandbox', fr: 'Aperçu · Bac à sable', ru: 'Тест · песочница', pt: 'Prévia · Sandbox', it: 'Anteprima · Sandbox', ja: 'プレビュー · サンドボックス', ko: '미리보기 · 샌드박스', zh: '预览 · 沙盒' },
  'Preview ready': { de: 'Vorschau bereit', es: 'Vista previa lista', fr: 'Aperçu prêt', ru: 'Тест готов', pt: 'Prévia pronta', it: 'Anteprima pronta', ja: 'プレビュー完了', ko: '미리보기 완료', zh: '预览就绪' },
  'Promoting · Storybook': { de: 'Übernahme · Storybook', es: 'Promoviendo · Storybook', fr: 'Transfert · Storybook', ru: 'Выкатка · Storybook', pt: 'Promovendo · Storybook', it: 'Promozione · Storybook', ja: '反映中 · Storybook', ko: '반영 중 · Storybook', zh: '发布中 · Storybook' },
  'Promoted': { de: 'Übernommen', es: 'Promovido', fr: 'Déployé', ru: 'В продукте', pt: 'Promovido', it: 'Promosso', ja: '反映済み', ko: '반영됨', zh: '已发布' },
  'Preview discarded': { de: 'Vorschau verworfen', es: 'Vista previa descartada', fr: 'Aperçu abandonné', ru: 'Тест удалён', pt: 'Prévia descartada', it: 'Anteprima scartata', ja: 'プレビュー破棄済み', ko: '미리보기 삭제됨', zh: '已丢弃预览' },
  'Preview builds a safe Variant B first; Promote updates Storybook & flags affected screens.': { de: 'Vorschau baut erst Variante B; Übernahme aktualisiert Storybook & markiert betroffene Screens.', es: 'Vista previa crea Variante B segura; Promover actualiza Storybook y marca pantallas afectadas.', fr: 'L\'aperçu crée d\'abord une Variante B sûre ; Passer en produit met à jour Storybook et les écrans impactés.', ru: 'Тест собирает безопасный Вариант B; выкатка обновляет Storybook и снимает апрув с затронутых экранов.', pt: 'Prévia cria Variante B segura; Promover atualiza Storybook e marca telas afetadas.', it: 'Anteprima crea Variante B sicura; Promuovi aggiorna Storybook e segna gli schermi impattati.', ja: 'プレビューは安全な案Bを作成。反映時にStorybook更新と影響画面の再承認を実行します。', ko: '미리보기는 안전한 안 B를 먼저 생성하며, 반영 시 Storybook 동기화 및 영향 화면 재승인을 실행합니다.', zh: '预览先创建安全的方案 B；发布到产品时自动同步 Storybook 并标记受影响页面重新审批。' },
  'Select items above to build a Preview (Variant B) or apply directly.': { de: 'Elemente oben wählen für Vorschau (Variante B) oder direkte Anwendung.', es: 'Elige puntos arriba para crear vista previa (Variante B) o aplicar directo.', fr: 'Sélectionnez des points ci-dessus pour créer un aperçu (Variante B) ou appliquer.', ru: 'Выбери пункты выше, чтобы собрать тест (Вариант B) или применить сразу.', pt: 'Selecione itens acima para criar prévia (Variante B) ou aplicar direto.', it: 'Seleziona gli elementi sopra per creare anteprima (Variante B) o applicare.', ja: '上の項目を選んでプレビュー作成または直接適用します。', ko: '위 항목을 선택해 미리보기(안 B)를 만들거나 바로 적용하세요.', zh: '选择上方建议以生成预览（方案 B）或直接应用。' },
  'MCP enforces Storybook sync and clears approval on affected screens.': { de: 'MCP erzwingt Storybook-Sync und hebt Freigaben betroffener Screens auf.', es: 'MCP exige sincronizar Storybook y reinicia aprobación en pantallas afectadas.', fr: 'MCP impose la synchro Storybook et réinitialise l\'approbation des écrans impactés.', ru: 'MCP требует обновить Storybook и снимает апрув с затронутых экранов на повторную приёмку.', pt: 'MCP exige sincronizar Storybook e limpa aprovação das telas afetadas.', it: 'MCP richiede sync Storybook e resetta approvazione sugli schermi impattati.', ja: 'MCPがStorybook同期と影響画面の再承認を強制します。', ko: 'MCP가 Storybook 동기화 및 영향 화면 재승인을 강제합니다.', zh: 'MCP 将强制同步 Storybook 并重置受影响页面的批准状态。' },
  'Changes': { de: 'Änderungen', es: 'Cambios', fr: 'Historique', ru: 'Изменения', pt: 'Alterações', it: 'Modifiche', ja: '変更履歴', ko: '변경 기록', zh: '变更记录' },
  'All project': { de: 'Gesamtes Projekt', es: 'Todo el proyecto', fr: 'Tout le projet', ru: 'Весь проект', pt: 'Todo o projeto', it: 'Tutto il progetto', ja: 'プロジェクト全体', ko: '전체 프로젝트', zh: '整个项目' },
  'This screen': { de: 'Dieser Screen', es: 'Esta pantalla', fr: 'Cet écran', ru: 'Этот экран', pt: 'Esta tela', it: 'Questa schermata', ja: 'この画面', ko: '이 화면', zh: '当前页面' },
  'Search changes, components, threads...': { de: 'Änderungen, Komponenten, Threads suchen...', es: 'Buscar cambios, componentes, hilos...', fr: 'Rechercher changements, composants, fils...', ru: 'Поиск по изменениям, компонентам, тредам...', pt: 'Buscar alterações, componentes, threads...', it: 'Cerca modifiche, componenti, thread...', ja: '変更・コンポーネント・スレッドを検索...', ko: '변경, 컴포넌트, 스레드 검색...', zh: '搜索变更、组件、线程...' },
  'No changes recorded yet.': { de: 'Noch keine Änderungen erfasst.', es: 'Aún no hay cambios registrados.', fr: 'Aucun changement enregistré.', ru: 'Изменений пока нет.', pt: 'Nenhuma alteração registrada ainda.', it: 'Nessuna modifica registrata.', ja: '変更履歴はまだありません。', ko: '아직 기록된 변경 사항이 없습니다.', zh: '暂无变更记录。' },
  'No matching changes found.': { de: 'Keine passenden Änderungen gefunden.', es: 'No se encontraron cambios.', fr: 'Aucun changement correspondant.', ru: 'По этому запросу ничего не найдено.', pt: 'Nenhuma alteração encontrada.', it: 'Nessuna modifica trovata.', ja: '一致する変更はありません。', ko: '일치하는 변경 사항이 없습니다.', zh: '未找到匹配的变更。' },
  'Open thread': { de: 'Thread öffnen', es: 'Abrir hilo', fr: 'Ouvrir le fil', ru: 'Открыть тред', pt: 'Abrir thread', it: 'Apri thread', ja: 'スレッドを開く', ko: '스레드 열기', zh: '打开线程' },
  'Rollback': { de: 'Zurücksetzen', es: 'Revertir', fr: 'Annuler', ru: 'Откатить', pt: 'Reverter', it: 'Ripristina', ja: 'ロールバック', ko: '되돌리기', zh: '回滚' },
  'Delivered': { de: 'Geliefert', es: 'Entregado', fr: 'Livré', ru: 'Готово', pt: 'Entregue', it: 'Consegnato', ja: '反映済み', ko: '반영됨', zh: '已交付' },
  'Sound map': { de: 'Klang-Zuordnung', es: 'Mapa de sonidos', fr: 'Carte des sons', ru: 'Карта звуков', pt: 'Mapa de sons', it: 'Mappa suoni', ja: 'サウンドマップ', ko: '사운드 맵', zh: '音效映射' },
  'Click any row to audition': { de: 'Klicken zum Vorhören', es: 'Haz clic para probar', fr: 'Cliquer pour écouter', ru: 'Нажми на любую строку для прослушки', pt: 'Clique para ouvir', it: 'Clicca per ascoltare', ja: 'クリックして試聴', ko: '클릭해서 들어보기', zh: '点击任意项试听' },
  'Buttons & tabs': { de: 'Buttons & Tabs', es: 'Botones y pestañas', fr: 'Boutons et onglets', ru: 'Кнопки и вкладки', pt: 'Botões e abas', it: 'Pulsanti e schede', ja: 'ボタン・タブ', ko: '버튼 및 탭', zh: '按钮与标签' },
  'Toolbar, rail icons, drawer tabs': { de: 'Toolbar, Leiste, Drawer-Tabs', es: 'Barra, iconos, pestañas', fr: 'Barre, icônes, onglets', ru: 'Тулбар, рейка, вкладки справа', pt: 'Barra, ícones, abas', it: 'Toolbar, icone, schede', ja: 'ツールバー・タブ', ko: '툴바, 아이콘, 탭', zh: '工具栏、侧栏、标签' },
  'Screen tree': { de: 'Screen-Baum', es: 'Árbol de pantallas', fr: 'Arbre des écrans', ru: 'Дерево страниц', pt: 'Árvore de telas', it: 'Albero schermate', ja: '画面ツリー', ko: '화면 트리', zh: '页面树' },
  'Sidebar pages, Prev / Next': { de: 'Seitenleiste, Zurück / Weiter', es: 'Lista lateral, Ant. / Sig.', fr: 'Pages latérales, Préc. / Suiv.', ru: 'Страницы слева, Пред / След', pt: 'Páginas laterais, Ant. / Próx.', it: 'Pagine laterali, Prec. / Succ.', ja: 'サイドバー・前後', ko: '사이드바, 이전/다음', zh: '侧栏页面、上一页/下一页' },
  'Toggles & modes': { de: 'Schalter & Modi', es: 'Interruptores y modos', fr: 'Bascules et modes', ru: 'Тумблеры и режимы', pt: 'Alternadores e modos', it: 'Interruttori e modalità', ja: 'トグル・モード', ko: '토글 및 모드', zh: '开关与模式' },
  'Role, State, Light / Dark, Brain': { de: 'Rolle, Zustand, Hell / Dunkel, Brain', es: 'Rol, Estado, Claro / Oscuro, Brain', fr: 'Rôle, État, Clair / Sombre, Brain', ru: 'Роль, Состояние, Тема, Brain', pt: 'Função, Estado, Claro / Escuro, Brain', it: 'Ruolo, Stato, Chiaro / Scuro, Brain', ja: 'ロール・状態・テーマ・Brain', ko: '역할, 상태, 테마, Brain', zh: '角色、状态、明暗、Brain' },
  'Dials & sliders': { de: 'Regler & Schieber', es: 'Dial y deslizadores', fr: 'Molettes et curseurs', ru: 'Крутилки и шторка', pt: 'Mostradores e controles', it: 'Ghiere e cursori', ja: 'ダイヤル・スライダー', ko: '다이얼 및 슬라이더', zh: '旋钮与滑块' },
  'Compare swipe, zoom, viewports': { de: 'Compare-Wischen, Zoom, Viewport', es: 'Compare, zoom, viewport', fr: 'Compare, zoom, viewport', ru: 'Шторка Compare, зум, ширина', pt: 'Compare, zoom, viewport', it: 'Compare, zoom, viewport', ja: '比較スワイプ・ズーム', ko: '비교 스와이프, 줌, 뷰포트', zh: '对比滑动、缩放、视口' },
  'Place pin': { de: 'Pin setzen', es: 'Poner pin', fr: 'Poser un pin', ru: 'Поставить пин', pt: 'Colocar pin', it: 'Metti pin', ja: 'ピン配置', ko: '핀 찍기', zh: '放置图钉' },
  'Canvas click': { de: 'Klick auf Canvas', es: 'Clic en lienzo', fr: 'Clic sur scène', ru: 'Клик по экрану', pt: 'Clique na tela', it: 'Clic su canvas', ja: '画面クリック', ko: '캔버스 클릭', zh: '画布点击' },
  'Batch copy': { de: 'Kommentare kopieren', es: 'Copia por lote', fr: 'Copie groupée', ru: 'Копия агенту', pt: 'Cópia em lote', it: 'Copia batch', ja: '一括コピー', ko: '일괄 복사', zh: '批量复制' },
  'Screen / Resolve': { de: 'Screen / Lösen', es: 'Pantalla / Resolver', fr: 'Écran / Résoudre', ru: 'Экран / Решить', pt: 'Tela / Resolver', it: 'Schermo / Risolvi', ja: '画面承認・解決', ko: '화면 승인/해결', zh: '批准/解决' },
  'Double latch': { de: 'Doppel-Klick', es: 'Doble clic', fr: 'Double loquet', ru: 'Двойной клик', pt: 'Trava dupla', it: 'Doppio scatto', ja: 'ダブルラッチ', ko: '더블 래치', zh: '双段卡扣' },
  'No live issues detected on this screen': { de: 'Keine Probleme auf diesem Screen erkannt', es: 'Sin problemas detectados en esta pantalla', fr: 'Aucun problème détecté sur cet écran', ru: 'На этом экране проблем не найдено', pt: 'Nenhum problema detectado nesta tela', it: 'Nessun problema rilevato su questa schermata', ja: 'この画面で問題は検出されませんでした', ko: '이 화면에서 감지된 문제가 없습니다', zh: '当前页面未检测到问题' },
  'Optional benchmark ideas': { de: 'Optionale Benchmark-Ideen', es: 'Ideas opcionales de referencia', fr: 'Idées d\'amélioration (optionnel)', ru: 'Идеи улучшений по эталонам (опционально)', pt: 'Ideias opcionais de referência', it: 'Idee opzionali dai benchmark', ja: '改善アイデア（任意）', ko: '선택적 벤치마크 아이디어', zh: '可选标杆优化建议' },
  'Compare': { de: 'Vergleichen', es: 'Comparar', fr: 'Comparer', ru: 'Сравнить', pt: 'Comparar', it: 'Confronta', ja: '比較', ko: '비교', zh: '对比' },
  'Before / After': { de: 'Vorher / Nachher', es: 'Antes / Después', fr: 'Avant / Après', ru: 'До / После', pt: 'Antes / Depois', it: 'Prima / Dopo', ja: '前後比較', ko: '전 / 후', zh: '前后对比' },
  'Compare Before / After': { de: 'Vorher / Nachher vergleichen', es: 'Comparar Antes / Después', fr: 'Comparer Avant / Après', ru: 'Сравнить До / После', pt: 'Comparar Antes / Depois', it: 'Confronta Prima / Dopo', ja: '前後を比較', ko: '전/후 비교 열기', zh: '打开前后对比' },
  'Exit Before / After': { de: 'Vorher / Nachher beenden', es: 'Salir de Antes / Después', fr: 'Quitter Avant / Après', ru: 'Выйти из До / После', pt: 'Sair de Antes / Depois', it: 'Esci da Prima / Dopo', ja: '前後比較を終了', ko: '전/후 비교 종료', zh: '退出前后对比' },
  'Exit A/B split (Esc)': { de: 'A/B-Vergleich beenden (Esc)', es: 'Salir de A/B (Esc)', fr: 'Quitter A/B (Esc)', ru: 'Выйти из A/B (Esc)', pt: 'Sair do A/B (Esc)', it: 'Esci da A/B (Esc)', ja: 'A/B比較を終了 (Esc)', ko: 'A/B 비교 종료 (Esc)', zh: '退出 A/B 对比 (Esc)' },
  'Diff overlay': { de: 'Diff-Ansicht', es: 'Capa Diff', fr: 'Calque Diff', ru: 'Подсветка отличий (Diff)', pt: 'Camada Diff', it: 'Overlay Diff', ja: '差分ハイライト', ko: '차이점 표시 (Diff)', zh: '差异高亮 (Diff)' },
  'Current (live)': { de: 'Aktuell (Live)', es: 'Actual (en vivo)', fr: 'Actuel (live)', ru: 'Текущий (live)', pt: 'Atual (ao vivo)', it: 'Attuale (live)', ja: '現在（本番）', ko: '현재 (라이브)', zh: '当前（线上）' },
  'Dismiss variants': { de: 'Varianten ausblenden', es: 'Ocultar variantes', fr: 'Masquer les variantes', ru: 'Скрыть варианты', pt: 'Ocultar variantes', it: 'Nascondi varianti', ja: 'バリエーションを非表示', ko: '안 숨기기', zh: '隐藏变体' },
  'Preview sandbox': { de: 'Vorschau-Sandbox', es: 'Sandbox de vista previa', fr: 'Bac à sable aperçu', ru: 'Тест · песочница', pt: 'Sandbox de prévia', it: 'Sandbox anteprima', ja: 'プレビューサンドボックス', ko: '미리보기 샌드박스', zh: '预览沙盒' },
  'Waiting for agent Variant B': { de: 'Wartet auf Variante B vom Agenten', es: 'Esperando Variante B del agente', fr: 'En attente de Variante B', ru: 'Ждем Вариант B от агента', pt: 'Aguardando Variante B do agente', it: 'In attesa di Variante B', ja: 'エージェントの案B待機中', ko: '에이전트의 안 B 대기 중', zh: '等待 Agent 生成方案 B' },
  'Storybook impact ↗': { de: 'Storybook-Wirkung ↗', es: 'Impacto Storybook ↗', fr: 'Impact Storybook ↗', ru: 'Затронет Storybook ↗', pt: 'Impacto Storybook ↗', it: 'Impatto Storybook ↗', ja: 'Storybook影響 ↗', ko: 'Storybook 영향 ↗', zh: 'Storybook 影响 ↗' },
  'No A/B variants or Before shots on this screen yet. Run a Preview test in Brain to compare Variant B.': { de: 'Noch keine A/B-Varianten oder Vorher-Shots. Starte einen Vorschau-Test in Brain für Variante B.', es: 'Aún no hay variantes A/B ni capturas Antes. Crea una prueba en Brain para comparar Variante B.', fr: 'Pas encore de variantes A/B ni de captures Avant. Lancez un aperçu dans Brain pour comparer Variante B.', ru: 'На этом экране пока нет A/B вариантов и снимков До. Запусти тест в Brain, чтобы сравнить Вариант B.', pt: 'Ainda sem variantes A/B ou capturas Antes. Rode uma prévia no Brain para comparar Variante B.', it: 'Ancora nessuna variante A/B o screenshot Prima. Avvia un test in Brain per confrontare Variante B.', ja: 'この画面にはまだA/B案や前後ショットがありません。Brainからプレビューテストを作成してください。', ko: '이 화면에는 아직 A/B 안이나 이전 캡처가 없습니다. Brain에서 미리보기 테스트를 시작하세요.', zh: '当前页面暂无 A/B 方案或变更前截图。请在 Brain 中创建预览测试以对比方案 B。' },
  'Storybook impact': { de: 'Storybook-Wirkung', es: 'Impacto Storybook', fr: 'Impact Storybook', ru: 'Влияние на Storybook', pt: 'Impacto Storybook', it: 'Impatto Storybook', ja: 'Storybook への影響', ko: 'Storybook 영향', zh: 'Storybook 影响范围' },
  'Promoting Variant B to product updates shared Storybook components below and automatically clears Approved status on affected screens so you can re-verify them.': { de: 'Die Übernahme von Variante B aktualisiert die gemeinsamen Storybook-Komponenten unten und setzt die Freigabe betroffener Screens automatisch zurück.', es: 'Promover Variante B actualiza los componentes compartidos de Storybook y reinicia el estado Aprobado en las pantallas afectadas.', fr: 'Passer la Variante B en produit met à jour les composants Storybook ci-dessous et réinitialise le statut Approuvé des écrans impactés.', ru: 'Выкатка Варианта B в продукт обновит перечисленные общие компоненты Storybook и автоматически снимет статус «Утвержден» с затронутых экранов, чтобы ты перепроверил их.', pt: 'Promover a Variante B atualiza os componentes compartilhados do Storybook e limpa Aprovado nas telas afetadas.', it: 'Promuovere Variante B aggiorna i componenti Storybook condivisi qui sotto e azzera Approvato sugli schermi impattati.', ja: '案Bを本番に反映すると下の共有Storybookコンポーネントが更新され、影響画面の承認状態が自動的に再確認へリセットされます。', ko: '안 B를 제품에 반영하면 아래 공유 Storybook 컴포넌트가 업데이트되고 영향받는 화면의 승인 상태가 자동으로 재검토로 전환됩니다.', zh: '将方案 B 发布到产品会更新以下共享 Storybook 组件，并自动清除受影响页面的已批准状态以便重新验收。' },
  'Click to open in Storybook': { de: 'Zum Öffnen in Storybook klicken', es: 'Clic para abrir en Storybook', fr: 'Cliquer pour ouvrir dans Storybook', ru: 'Клик открывает в Storybook', pt: 'Clique para abrir no Storybook', it: 'Clicca per aprire in Storybook', ja: 'クリックしてStorybookで開く', ko: '클릭해 Storybook에서 열기', zh: '点击在 Storybook 中打开' },
  'Approved → Re-review': { de: 'Freigegeben → Neu prüfen', es: 'Aprobado → Re-revisar', fr: 'Approuvé → À revoir', ru: 'Утвержден → На проверку', pt: 'Aprovado → Re-revisar', it: 'Approvato → Da rivedere', ja: '承認済 → 再確認', ko: '승인됨 → 재검토', zh: '已批准 → 需复核' },
  'Unapproved': { de: 'Nicht freigegeben', es: 'Sin aprobar', fr: 'Non approuvé', ru: 'Не утвержден', pt: 'Não aprovado', it: 'Non approvato', ja: '未承認', ko: '미승인', zh: '未批准' },
  'No other product screens share these components.': { de: 'Keine anderen Screens nutzen diese Komponenten.', es: 'Ninguna otra pantalla comparte estos componentes.', fr: 'Aucun autre écran ne partage ces composants.', ru: 'Другие экраны продукта не используют эти компоненты.', pt: 'Nenhuma outra tela compartilha esses componentes.', it: 'Nessun altro schermo condivide questi componenti.', ja: 'これらのコンポーネントを共有する他の画面はありません。', ko: '이 컴포넌트를 공유하는 다른 화면이 없습니다.', zh: '没有其他产品页面共享这些组件。' },
  'Product passport': { de: 'Produktpass', es: 'Pasaporte del producto', fr: 'Passeport produit', ru: 'Паспорт продукта', pt: 'Passaporte do produto', it: 'Passaporto prodotto', ja: 'プロダクトパスポート', ko: '제품 패스포트', zh: '产品档案' },
  'Set up': { de: 'Einrichten', es: 'Configurar', fr: 'Configurer', ru: 'Настроить', pt: 'Configurar', it: 'Configura', ja: '設定', ko: '설정', zh: '设置' },
  'Save passport': { de: 'Speichern', es: 'Guardar', fr: 'Enregistrer', ru: 'Сохранить паспорт', pt: 'Salvar', it: 'Salva', ja: '保存', ko: '저장', zh: '保存档案' },
  'Not configured yet · agents can fill this once via MCP or you can edit it here.': { de: 'Noch nicht eingerichtet · Agenten können dies per MCP ausfüllen oder du bearbeitest es hier.', es: 'Aún sin configurar · los agentes pueden completarlo por MCP o puedes editarlo aquí.', fr: 'Pas encore configuré · les agents peuvent le remplir via MCP ou vous pouvez l\'éditer ici.', ru: 'Пока не заполнен · агент заполнит его 1 раз через MCP при осмотре приложения, либо задай вручную.', pt: 'Ainda não configurado · agentes podem preencher via MCP ou edite aqui.', it: 'Non ancora configurato · gli agenti possono compilarlo via MCP o modificalo qui.', ja: '未設定 · エージェントがMCPで一度入力するか、ここで編集できます。', ko: '아직 미설정 · 에이전트가 MCP로 채우거나 여기서 직접 편집할 수 있습니다.', zh: '尚未配置 · Agent 可通过 MCP 自动填写，或在此手动编辑。' },
  'Screen breakdown': { de: 'Screen-Analyse', es: 'Análisis de pantalla', fr: 'Analyse de l\'écran', ru: 'Разбор экрана (Brain)', pt: 'Análise da tela', it: 'Analisi schermata', ja: '画面分析', ko: '화면 분석', zh: '页面分析' },
  'Unconfigured': { de: 'Nicht konfiguriert', es: 'Sin configurar', fr: 'Non configuré', ru: 'Не настроено', pt: 'Não configurado', it: 'Non configurato', ja: '未設定', ko: '미설정', zh: '未配置' },
  'Applies to all actions at once': { de: 'Gilt für alle Aktionen gleichzeitig', es: 'Se aplica a todas las acciones', fr: 'S\'applique à toutes les actions', ru: 'Меняет все звуки комплектом', pt: 'Aplica em todas as ações', it: 'Si applica a tutte le azioni', ja: '全アクションに一括適用', ko: '모든 동작에 일괄 적용', zh: '一键应用到全部操作' },
  'Approve / Resolve': { de: 'Freigeben / Lösen', es: 'Aprobar / Resolver', fr: 'Approuver / Résoudre', ru: 'Утвердить / Решить', pt: 'Aprovar / Resolver', it: 'Approva / Risolvi', ja: '承認 / 解決', ko: '승인 / 해결', zh: '批准 / 解决' },
  'Auto (match theme)': { de: 'Auto (passend zum Thema)', es: 'Auto (según tema)', fr: 'Auto (selon le thème)', ru: 'Авто (под тему)', pt: 'Auto (conforme o tema)', it: 'Auto (segue il tema)', ja: '自動（テーマに合わせる）', ko: '자동 (테마에 맞춤)', zh: '自动（匹配主题）' },
  'Choose UI font packs for labels and specs, and toggle Dot-Matrix OLED numerals on live gauges.': { de: 'Wähle UI-Schriftpakete für Beschriftungen und Specs sowie Dot-Matrix-OLED-Ziffern auf Anzeigen.', es: 'Elige paquetes de fuentes para la interfaz y activa cifras OLED matriciales en indicadores.', fr: 'Choisissez les polices de l\'interface et activez les chiffres OLED matriciels sur les compteurs.', ru: 'Выбери шрифтовую пару для интерфейса и спеки, а также точечные OLED-цифры для живых приборов доски.', pt: 'Escolha pacotes de fonte para interface e specs, e ative números OLED matriciais nos medidores.', it: 'Scegli i set di font per interfaccia e specifiche e attiva le cifre OLED a matrice sui quadranti.', ja: 'UIや仕様書のフォントセットと、ライブ計器のドットマトリクスOLED数字を切り替えます。', ko: 'UI 및 스펙 글꼴 팩을 선택하고 라이브 계기판의 도트 매트릭스 OLED 숫자를 전환하세요.', zh: '选择界面与规格文档的字体组合，并切换实时仪表上的点阵 OLED 数字。' },
  'Choose board material, surface texture, and Light or Dark workspace mode.': { de: 'Wähle Gehäusematerial, Oberflächenstruktur sowie Hell- oder Dunkelmodus.', es: 'Elige material del tablero, textura de superficie y modo Claro u Oscuro.', fr: 'Choisissez le matériau, la texture et le mode Clair ou Sombre.', ru: 'Выбери материал корпуса доски, фактуру поверхности и светлый или тёмный режим.', pt: 'Escolha o material do painel, textura e modo Claro ou Escuro.', it: 'Scegli materiale, texture di superficie e modalità Chiara o Scura.', ja: 'ボードの素材・質感とライト／ダークモードを選択します。', ko: '보드 소재, 표면 질감, 라이트/다크 모드를 선택하세요.', zh: '选择面板材质、表面质感以及浅色或深色模式。' },
  'Click to audition · pick any sound per action': { de: 'Klicken zum Hören · Sound pro Aktion wählen', es: 'Clic para oír · elige sonido por acción', fr: 'Cliquer pour tester · choisir par action', ru: 'Клик - прослушка · выбери любой звук для каждого действия', pt: 'Clique para ouvir · escolha por ação', it: 'Clicca per ascoltare · scegli per azione', ja: 'クリックで試聴・操作ごとに個別設定', ko: '클릭해 듣기 · 동작별 소리 선택', zh: '点击试听 · 为每个操作单独选音' },
  'Comments, replies, search': { de: 'Kommentare, Antworten, Suche', es: 'Comentarios, respuestas, búsqueda', fr: 'Commentaires, réponses, recherche', ru: 'Комментарии, ответы, поиск', pt: 'Comentários, respostas, busca', it: 'Commenti, risposte, ricerca', ja: 'コメント・返信・検索', ko: '댓글, 답글, 검색', zh: '评论、回复、搜索' },
  'Live Mac keyboard · switches': { de: 'Live-Mac-Tastatur · Switches', es: 'Teclado Mac en vivo · switches', fr: 'Clavier Mac en direct · switchs', ru: 'Живая Mac-клавиатура · свитчи', pt: 'Teclado Mac ao vivo · switches', it: 'Tastiera Mac live · switch', ja: 'ライブMacキーボード・スイッチ', ko: '라이브 Mac 키보드 · 스위치', zh: '实时 Mac 键盘 · 轴体' },
  'Master volume': { de: 'Gesamtlautstärke', es: 'Volumen general', fr: 'Volume général', ru: 'Общая громкость', pt: 'Volume geral', it: 'Volume generale', ja: 'マスター音量', ko: '전체 볼륨', zh: '主音量' },
  'Native OS sans + monospace': { de: 'Native OS-Sans + Monospace', es: 'Sans + monoespaciada nativa', fr: 'Sans + monospace natif', ru: 'Стандартные шрифты системы', pt: 'Fontes nativas do sistema', it: 'Font nativi di sistema', ja: 'OS標準サンセリフ + 等幅', ko: 'OS 기본 산세리프 + 고정폭', zh: '系统原生无衬线 + 等宽字体' },
  'Paired 1:1': { de: 'Paar 1:1', es: 'Par 1:1', fr: 'Paire 1:1', ru: 'Пара 1:1', pt: 'Par 1:1', it: 'Coppia 1:1', ja: '1:1 ペア', ko: '1:1 페어', zh: '1:1 成对' },
  'Pick a full sound kit or fine-tune switches, encoders, and volume for every board action.': { de: 'Wähle ein komplettes Klangpaket oder stimme Switches, Encoder und Lautstärke pro Aktion fein ab.', es: 'Elige un kit completo o ajusta switches, diales y volumen individual para cada acción.', fr: 'Choisissez un kit sonore complet ou réglez switchs, molettes et volume pour chaque action.', ru: 'Выбери готовую звуковую тему или тонко настрой свитчи, крутилки и громкость для каждого действия.', pt: 'Escolha um kit completo ou ajuste switches, seletores e volume de cada ação.', it: 'Scegli un kit sonoro completo o regola switch, ghiere e volume per ogni azione.', ja: 'サウンドキットを選ぶか、操作ごとにスイッチ・ダイヤル・音量を細かく調整します。', ko: '사운드 테마를 고르거나 각 동작별 스위치, 다이얼, 볼륨을 세밀하게 조정하세요.', zh: '选择整套音效主题，或为每个操作微调轴体、旋钮和独立音量。' },
  'Snapshot 1:1': { de: 'HD-Paar 1:1', es: 'Par HD 1:1', fr: 'Paire HD 1:1', ru: 'Снимок 1:1', pt: 'Par HD 1:1', it: 'Coppia HD 1:1', ja: '1:1 スナップショット', ko: '1:1 스냅샷', zh: '1:1 对比快照' },
  'Sound theme': { de: 'Klangthema', es: 'Tema de sonido', fr: 'Thème sonore', ru: 'Звуковая тема', pt: 'Tema de som', it: 'Tema audio', ja: 'サウンドテーマ', ko: '사운드 테마', zh: '音效主题' },
  'Switches type with material theme': { de: 'Passt Schrift an Material-Thema an', es: 'Cambia la tipografía según el tema', fr: 'Adapte la police au thème', ru: 'Меняет шрифт вместе с темой корпуса', pt: 'Adapta a fonte ao tema de material', it: 'Adatta il font al tema materiale', ja: 'テーマ素材に合わせて書体を切替', ko: '테마 소재에 맞춰 글꼴 전환', zh: '随材质主题自动切换字体' },
  'System Default': { de: 'Systemstandard', es: 'Predeterminado del sistema', fr: 'Système par défaut', ru: 'Системный', pt: 'Padrão do sistema', it: 'Predefinito di sistema', ja: 'システム標準', ko: '시스템 기본', zh: '系统默认' },
  'Typing': { de: 'Tippen', es: 'Escritura', fr: 'Saisie', ru: 'Набор текста', pt: 'Digitação', it: 'Digitazione', ja: 'タイピング', ko: '타이핑', zh: '打字输入' },
  'Undo (⌘Z)': { de: 'Rückgängig (⌘Z)', es: 'Deshacer (⌘Z)', fr: 'Annuler (⌘Z)', ru: 'Отменить (⌘Z)', pt: 'Desfazer (⌘Z)', it: 'Annulla (⌘Z)', ja: '元に戻す (⌘Z)', ko: '실행 취소 (⌘Z)', zh: '撤销 (⌘Z)' },
  '⇄ Compare': { de: '⇄ Vergleich', es: '⇄ Comparar', fr: '⇄ Comparer', ru: '⇄ Сравнить', pt: '⇄ Comparar', it: '⇄ Confronta', ja: '⇄ 比較', ko: '⇄ 비교', zh: '⇄ 对比' },
  'All components': { de: 'Alle Komponenten', es: 'Todos los componentes', fr: 'Tous les composants', ru: 'Все компоненты', pt: 'Todos os componentes', it: 'Tutti i componenti', ja: 'すべてのコンポーネント', ko: '모든 컴포넌트', zh: '所有组件' },
  'Open →': { de: 'Öffnen →', es: 'Abrir →', fr: 'Ouvrir →', ru: 'Открыть →', pt: 'Abrir →', it: 'Apri →', ja: '開く →', ko: '열기 →', zh: '打开 →' },
};

// Dynamic prefix/pattern translators for strings with embedded counts/numbers
const DYNAMIC_RULES = [
  {
    re: /^Copy instructions \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Anweisungen kopieren (${m[1]})`,
      es: `Copiar instrucciones (${m[1]})`,
      fr: `Copier les instructions (${m[1]})`,
      ru: `Копировать инструкции (${m[1]})`,
      pt: `Copiar instruções (${m[1]})`,
      it: `Copia istruzioni (${m[1]})`,
      ja: `指示をコピー (${m[1]})`,
      ko: `지시사항 복사 (${m[1]})`,
      zh: `复制指令 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Build preview \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Vorschau bauen (${m[1]})`,
      es: `Crear vista previa (${m[1]})`,
      fr: `Créer un aperçu (${m[1]})`,
      ru: `Собрать в тест (${m[1]})`,
      pt: `Criar prévia (${m[1]})`,
      it: `Crea anteprima (${m[1]})`,
      ja: `プレビュー作成 (${m[1]})`,
      ko: `미리보기 생성 (${m[1]})`,
      zh: `生成预览 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Apply to product \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Im Produkt (${m[1]})`,
      es: `Al producto (${m[1]})`,
      fr: `Au produit (${m[1]})`,
      ru: `В продукт (${m[1]})`,
      pt: `No produto (${m[1]})`,
      it: `Al prodotto (${m[1]})`,
      ja: `本番適用 (${m[1]})`,
      ko: `제품 적용 (${m[1]})`,
      zh: `应用到产品 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Storybook components \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Storybook-Komponenten (${m[1]})`,
      es: `Componentes Storybook (${m[1]})`,
      fr: `Composants Storybook (${m[1]})`,
      ru: `Компоненты Storybook (${m[1]})`,
      pt: `Componentes Storybook (${m[1]})`,
      it: `Componenti Storybook (${m[1]})`,
      ja: `Storybook コンポーネント (${m[1]})`,
      ko: `Storybook 컴포넌트 (${m[1]})`,
      zh: `Storybook 组件 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Affected screens \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Betroffene Screens (${m[1]})`,
      es: `Pantallas afectadas (${m[1]})`,
      fr: `Écrans impactés (${m[1]})`,
      ru: `Затронутые экраны (${m[1]})`,
      pt: `Telas afetadas (${m[1]})`,
      it: `Schermi impattati (${m[1]})`,
      ja: `影響を受ける画面 (${m[1]})`,
      ko: `영향받는 화면 (${m[1]})`,
      zh: `受影响的页面 (${m[1]})`,
    })[loc],
  },
  {
    re: /^(\d+) will reset Approved$/,
    fn: (loc, m) => ({
      de: `${m[1]} verlieren Freigabe`,
      es: `${m[1]} perderán Aprobado`,
      fr: `${m[1]} perdront Approuvé`,
      ru: `С ${m[1]} снимется «Утвержден»`,
      pt: `${m[1]} perderão Aprovado`,
      it: `${m[1]} perderanno Approvato`,
      ja: `${m[1]}件の承認がリセット`,
      ko: `${m[1]}개 화면 승인 해제`,
      zh: `${m[1]} 个页面将重置已批准`,
    })[loc],
  },
  {
    re: /^Before \/ After \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Vorher / Nachher (${m[1]})`,
      es: `Antes / Después (${m[1]})`,
      fr: `Avant / Après (${m[1]})`,
      ru: `До / После (${m[1]})`,
      pt: `Antes / Depois (${m[1]})`,
      it: `Prima / Dopo (${m[1]})`,
      ja: `前後比較 (${m[1]})`,
      ko: `전 / 후 비교 (${m[1]})`,
      zh: `前后对比 (${m[1]})`,
    })[loc],
  },
  {
    re: /^A\/B tests & variants \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `A/B-Tests & Varianten (${m[1]})`,
      es: `Pruebas A/B y variantes (${m[1]})`,
      fr: `Tests A/B et variantes (${m[1]})`,
      ru: `A/B тесты и варианты (${m[1]})`,
      pt: `Testes A/B e variantes (${m[1]})`,
      it: `Test A/B e varianti (${m[1]})`,
      ja: `A/Bテストと案 (${m[1]})`,
      ko: `A/B 테스트 및 안 (${m[1]})`,
      zh: `A/B 测试与方案 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Storybook impact: (\d+) components · (\d+) screens(?: \((\d+) approved\))?$/,
    fn: (loc, m) => {
      const app = m[3] ? ` (${m[3]} approved)` : '';
      return ({
        de: `Storybook-Wirkung: ${m[1]} Komp. · ${m[2]} Screens${m[3] ? ` (${m[3]} freigegeben)` : ''}`,
        es: `Impacto Storybook: ${m[1]} comp. · ${m[2]} pantallas${m[3] ? ` (${m[3]} aprobadas)` : ''}`,
        fr: `Impact Storybook : ${m[1]} comp. · ${m[2]} écrans${m[3] ? ` (${m[3]} approuvés)` : ''}`,
        ru: `Затронет Storybook: ${m[1]} комп. · ${m[2]} экранов${m[3] ? ` (${m[3]} утверждено)` : ''}`,
        pt: `Impacto Storybook: ${m[1]} comp. · ${m[2]} telas${m[3] ? ` (${m[3]} aprovadas)` : ''}`,
        it: `Impatto Storybook: ${m[1]} comp. · ${m[2]} schermi${m[3] ? ` (${m[3]} approvati)` : ''}`,
        ja: `Storybook影響: ${m[1]} コンポーネント · ${m[2]} 画面${m[3] ? ` (承認済 ${m[3]})` : ''}`,
        ko: `Storybook 영향: 컴포넌트 ${m[1]} · 화면 ${m[2]}${m[3] ? ` (승인 ${m[3]})` : ''}`,
        zh: `Storybook 影响: ${m[1]} 个组件 · ${m[2]} 个页面${m[3] ? ` (${m[3]} 已批准)` : ''}`,
      })[loc] || `Storybook impact: ${m[1]} components · ${m[2]} screens${app}`;
    },
  },
  {
    re: /^Create agent task \((\d+)\) · Before \/ After$/,
    fn: (loc, m) => ({
      de: `Agent-Aufgabe erstellen (${m[1]}) · Vorher / Nachher`,
      es: `Crear tarea para agente (${m[1]}) · Antes / Después`,
      fr: `Créer tâche agent (${m[1]}) · Avant / Après`,
      ru: `Собрать задачу агенту (${m[1]}) · До / После`,
      pt: `Criar tarefa ao agente (${m[1]}) · Antes / Depois`,
      it: `Crea attività agente (${m[1]}) · Prima / Dopo`,
      ja: `エージェントタスクを作成 (${m[1]}) · 前後比較`,
      ko: `에이전트 작업 생성 (${m[1]}) · 전/후 비교`,
      zh: `创建 Agent 任务 (${m[1]}) · 前后对比`,
    })[loc],
  },
  {
    re: /^Detected on this screen \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Auf diesem Screen erkannt (${m[1]})`,
      es: `Detectado en esta pantalla (${m[1]})`,
      fr: `Détecté sur cet écran (${m[1]})`,
      ru: `Найдено на этом экране (${m[1]})`,
      pt: `Detectado nesta tela (${m[1]})`,
      it: `Rilevato su questa schermata (${m[1]})`,
      ja: `この画面で検出 (${m[1]})`,
      ko: `이 화면에서 감지됨 (${m[1]})`,
      zh: `本页检测到 (${m[1]})`,
    })[loc],
  },
  {
    re: /^By section \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Nach Bereich (${m[1]})`,
      es: `Por sección (${m[1]})`,
      fr: `Par section (${m[1]})`,
      ru: `По разделам (${m[1]})`,
      pt: `Por seção (${m[1]})`,
      it: `Per sezione (${m[1]})`,
      ja: `セクション別 (${m[1]})`,
      ko: `섹션별 (${m[1]})`,
      zh: `按分区 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Points deducted \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Punktabzüge (${m[1]})`,
      es: `Puntos descontados (${m[1]})`,
      fr: `Points retirés (${m[1]})`,
      ru: `Где теряются баллы (${m[1]})`,
      pt: `Pontos descontados (${m[1]})`,
      it: `Punti detratti (${m[1]})`,
      ja: `減点項目 (${m[1]})`,
      ko: `감점 항목 (${m[1]})`,
      zh: `扣分项 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Approved screens: (\d+)\/(\d+) \((\d+)%\)$/,
    fn: (loc, m) => ({
      de: `Freigegebene Screens: ${m[1]}/${m[2]} (${m[3]}%)`,
      es: `Pantallas aprobadas: ${m[1]}/${m[2]} (${m[3]}%)`,
      fr: `Écrans approuvés : ${m[1]}/${m[2]} (${m[3]}%)`,
      ru: `Утверждено экранов: ${m[1]}/${m[2]} (${m[3]}%)`,
      pt: `Telas aprovadas: ${m[1]}/${m[2]} (${m[3]}%)`,
      it: `Schermate approvate: ${m[1]}/${m[2]} (${m[3]}%)`,
      ja: `承認済み画面: ${m[1]}/${m[2]} (${m[3]}%)`,
      ko: `승인된 화면: ${m[1]}/${m[2]} (${m[3]}%)`,
      zh: `已批准页面: ${m[1]}/${m[2]} (${m[3]}%)`,
    })[loc],
  },
  {
    re: /^Open threads: (\d+)$/,
    fn: (loc, m) => ({
      de: `Offene Threads: ${m[1]}`,
      es: `Hilos abiertos: ${m[1]}`,
      fr: `Fils ouverts : ${m[1]}`,
      ru: `Открытых тредов: ${m[1]}`,
      pt: `Threads abertas: ${m[1]}`,
      it: `Thread aperti: ${m[1]}`,
      ja: `未解決スレッド: ${m[1]}`,
      ko: `열린 스레드: ${m[1]}`,
      zh: `未解决线程: ${m[1]}`,
    })[loc],
  },
  {
    re: /^Top drag: (.+) \(-(\d+) pts\)$/,
    fn: (loc, m) => ({
      de: `Hauptbremse: ${m[1]} (-${m[2]} Pkt.)`,
      es: `Mayor freno: ${m[1]} (-${m[2]} pts)`,
      fr: `Frein principal : ${m[1]} (-${m[2]} pts)`,
      ru: `Главная просадка: ${m[1]} (-${m[2]} б.)`,
      pt: `Maior impacto: ${m[1]} (-${m[2]} pts)`,
      it: `Impatto principale: ${m[1]} (-${m[2]} pt)`,
      ja: `最大要因: ${m[1]} (-${m[2]} pt)`,
      ko: `주요 감점: ${m[1]} (-${m[2]}점)`,
      zh: `主要扣分项: ${m[1]} (-${m[2]} 分)`,
    })[loc],
  },
  {
    re: /^All comments resolved \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Alle Kommentare erledigt (${m[1]})`,
      es: `Todos los comentarios resueltos (${m[1]})`,
      fr: `Tous les commentaires résolus (${m[1]})`,
      ru: `Все комменты решены (${m[1]})`,
      pt: `Todos os comentários resolvidos (${m[1]})`,
      it: `Tutti i commenti risolti (${m[1]})`,
      ja: `すべてのコメントが解決済み (${m[1]})`,
      ko: `모든 댓글이 해결됨 (${m[1]})`,
      zh: `所有评论已解决 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Show (\d+) more \((\d+) left\)$/,
    fn: (loc, m) => ({
      de: `${m[1]} weitere anzeigen (${m[2]} übrig)`,
      es: `Mostrar ${m[1]} más (${m[2]} restantes)`,
      fr: `Afficher ${m[1]} de plus (${m[2]} restants)`,
      ru: `Показать еще ${m[1]} (осталось ${m[2]})`,
      pt: `Mostrar mais ${m[1]} (${m[2]} restantes)`,
      it: `Mostra altri ${m[1]} (${m[2]} rimasti)`,
      ja: `さらに ${m[1]} 件表示 (残り ${m[2]})`,
      ko: `${m[1]}개 더 보기 (${m[2]}개 남음)`,
      zh: `再显示 ${m[1]} 条 (剩余 ${m[2]})`,
    })[loc],
  },
  {
    re: /^Review \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Review (${m[1]})`,
      es: `Revisión (${m[1]})`,
      fr: `Revue (${m[1]})`,
      ru: `На проверке (${m[1]})`,
      pt: `Revisão (${m[1]})`,
      it: `Revisione (${m[1]})`,
      ja: `レビュー (${m[1]})`,
      ko: `리뷰 (${m[1]})`,
      zh: `待评审 (${m[1]})`,
    })[loc],
  },
  {
    re: /^(This screen|All|In Work|To Review|Resolved) (\d+)$/,
    fn: (loc, m) => {
      const base = PHRASES[m[1]]?.[loc];
      return base ? `${base} ${m[2]}` : null;
    },
  },
  {
    re: /^Copy prompt \((\d+)\)$/,
    fn: (loc, m) => {
      const base = PHRASES['Copy prompt']?.[loc];
      return base ? `${base} (${m[1]})` : null;
    },
  },
  {
    re: /^Copy comments \((\d+)\)$/,
    fn: (loc, m) => ({
      de: `Kommentare kopieren (${m[1]})`,
      es: `Copiar comentarios (${m[1]})`,
      fr: `Copier les commentaires (${m[1]})`,
      ru: `Копировать комменты (${m[1]})`,
      pt: `Copiar comentários (${m[1]})`,
      it: `Copia commenti (${m[1]})`,
      ja: `コメントをコピー (${m[1]})`,
      ko: `댓글 복사 (${m[1]})`,
      zh: `复制评论 (${m[1]})`,
    })[loc],
  },
  {
    re: /^Route: (.+)$/,
    fn: (loc, m) => ({ de: `Route: ${m[1]}`, es: `Ruta: ${m[1]}`, fr: `Route : ${m[1]}`, ru: `Маршрут: ${m[1]}`, pt: `Rota: ${m[1]}`, it: `Percorso: ${m[1]}`, ja: `ルート: ${m[1]}`, ko: `경로: ${m[1]}`, zh: `路由: ${m[1]}` })[loc],
  },
  {
    re: /^Open "(.+)"$/,
    fn: (loc, m) => ({ de: `"${m[1]}" öffnen`, es: `Abrir "${m[1]}"`, fr: `Ouvrir « ${m[1]} »`, ru: `Открыть «${m[1]}»`, pt: `Abrir "${m[1]}"`, it: `Apri "${m[1]}"`, ja: `「${m[1]}」を開く`, ko: `"${m[1]}" 열기`, zh: `打开“${m[1]}”` })[loc],
  },
  {
    re: /^(Show \u2197|Saved view|Reset|Locate|All comments|New thread|Click|Pin|\u2713 Approved)$/,
    fn: (loc, m) => ({
      'Show \u2197': { de: 'Zeigen \u2197', es: 'Ver \u2197', fr: 'Voir \u2197', ru: 'Показать \u2197', pt: 'Mostrar \u2197', it: 'Mostra \u2197', ja: '表示 \u2197', ko: '보기 \u2197', zh: '查看 \u2197' },
      'Saved view': { de: 'Gespeicherte Ansicht', es: 'Vista guardada', fr: 'Vue enregistrée', ru: 'Сохранённый ракурс', pt: 'Vista salva', it: 'Vista salvata', ja: '保存した視点', ko: '저장된 화면', zh: '已保存视图' },
      Reset: { de: 'Zurücksetzen', es: 'Restablecer', fr: 'Réinitialiser', ru: 'Сбросить', pt: 'Redefinir', it: 'Ripristina', ja: 'リセット', ko: '재설정', zh: '重置' },
      Locate: { de: 'Finden', es: 'Ubicar', fr: 'Localiser', ru: 'Найти', pt: 'Localizar', it: 'Trova', ja: '位置を表示', ko: '위치 찾기', zh: '定位' },
      'All comments': { de: 'Alle Kommentare', es: 'Todos los comentarios', fr: 'Tous les commentaires', ru: 'Все комментарии', pt: 'Todos os comentários', it: 'Tutti i commenti', ja: 'すべてのコメント', ko: '모든 댓글', zh: '所有评论' },
      'New thread': { de: 'Neuer Thread', es: 'Nuevo hilo', fr: 'Nouveau fil', ru: 'Новый тред', pt: 'Novo tópico', it: 'Nuovo thread', ja: '新規スレッド', ko: '새 스레드', zh: '新讨论' },
      Click: { de: 'Klick', es: 'Clic', fr: 'Clic', ru: 'Клик', pt: 'Clique', it: 'Clic', ja: 'クリック', ko: '클릭', zh: '点击' },
      Pin: { de: 'Pin', es: 'Pin', fr: 'Épingle', ru: 'Пин', pt: 'Pin', it: 'Pin', ja: 'ピン', ko: '핀', zh: '标注' },
      '\u2713 Approved': { de: '\u2713 Freigegeben', es: '\u2713 Aprobado', fr: '\u2713 Approuvé', ru: '\u2713 Утвержден', pt: '\u2713 Aprovado', it: '\u2713 Approvato', ja: '\u2713 承認済み', ko: '\u2713 승인됨', zh: '\u2713 已批准' },
    })[m[1]]?.[loc],
  },
  {
    re: /^Checks(?: \((\d+)\)| (\d+\/\d+)|(\.\.\.))?$/,
    fn: (loc, m) => {
      const w = ({ de: 'Checks', es: 'Comprobaciones', fr: 'Contrôles', ru: 'Проверки', pt: 'Verificações', it: 'Controlli', ja: 'チェック', ko: '검사', zh: '检查' })[loc];
      return w ? (m[1] ? `${w} (${m[1]})` : m[2] ? `${w} ${m[2]}` : m[3] ? `${w}...` : w) : null;
    },
  },
  {
    re: /^(\d+)\s*\/\s*(\d+)\s+approved$/,
    fn: (loc, m) => ({ de: `${m[1]} / ${m[2]} freigegeben`, es: `${m[1]} / ${m[2]} aprobadas`, fr: `${m[1]} / ${m[2]} approuvés`, ru: `${m[1]} / ${m[2]} утверждено`, pt: `${m[1]} / ${m[2]} aprovadas`, it: `${m[1]} / ${m[2]} approvati`, ja: `${m[1]} / ${m[2]} 承認済み`, ko: `${m[1]} / ${m[2]} 승인됨`, zh: `${m[1]} / ${m[2]} 已批准` })[loc],
  },
  {
    re: /^(\d+)\s+screens?$/,
    fn: (loc, m) => {
      const n = Number(m[1]); const mod10 = n % 10; const mod100 = n % 100;
      const ru = mod10 === 1 && mod100 !== 11 ? `${n} экран` : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? `${n} экрана` : `${n} экранов`;
      return ({ de: `${n} Screens`, es: `${n} pantallas`, fr: `${n} écrans`, ru, pt: `${n} telas`, it: `${n} schermi`, ja: `${n} 画面`, ko: `${n}개 화면`, zh: `${n} 个页面` })[loc];
    },
  },
  {
    re: /^(Show|Hide) (\d+) earlier repl(?:y|ies)$/,
    fn: (loc, m) => {
      const show = m[1] === 'Show';
      const n = Number(m[2]);
      const mod10 = n % 10;
      const mod100 = n % 100;
      const ruWord = mod10 === 1 && mod100 !== 11 ? 'ответ' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'ответа' : 'ответов';
      const ru = show ? `Показать ещё ${n} ${ruWord}` : `Свернуть ${n} ${ruWord}`;
      return ({ de: show ? `${n} ältere Antwort${n === 1 ? '' : 'en'} anzeigen` : `${n} ältere ausblenden`, es: show ? `Mostrar ${n} respuesta${n === 1 ? '' : 's'} anterior${n === 1 ? '' : 'es'}` : `Ocultar ${n} respuestas`, fr: show ? `Afficher ${n} réponse${n === 1 ? '' : 's'} précédente${n === 1 ? '' : 's'}` : `Masquer ${n} réponses`, ru, pt: show ? `Mostrar mais ${n} resposta${n === 1 ? '' : 's'}` : `Ocultar ${n} respostas`, it: show ? `Mostra ${n} rispost${n === 1 ? 'a' : 'e'} precedent${n === 1 ? 'e' : 'i'}` : `Nascondi ${n} risposte`, ja: show ? `以前の返信 ${n} 件を表示` : `以前の返信 ${n} 件を折りたたむ`, ko: show ? `이전 답글 ${n}개 더 보기` : `이전 답글 ${n}개 접기`, zh: show ? `展开其余 ${n} 条回复` : `收起 ${n} 条回复` })[loc];
    },
  },
  {
    re: /^(\d+)\s+repl(?:y|ies)$/,
    fn: (loc, m) => {
      const n = Number(m[1]); const mod10 = n % 10; const mod100 = n % 100;
      const ru = mod10 === 1 && mod100 !== 11 ? `${n} ответ` : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? `${n} ответа` : `${n} ответов`;
      return ({ de: `${n} Antwort${n === 1 ? '' : 'en'}`, es: `${n} respuesta${n === 1 ? '' : 's'}`, fr: `${n} réponse${n === 1 ? '' : 's'}`, ru, pt: `${n} resposta${n === 1 ? '' : 's'}`, it: `${n} rispost${n === 1 ? 'a' : 'e'}`, ja: `${n} 件の返信`, ko: `답글 ${n}개`, zh: `${n} 条回复` })[loc];
    },
  },
];

// Fast lookup maps built once
const phraseLookup = new Map(Object.entries(PHRASES));

export function loadSavedLocale() {
  try {
    const raw = String(
      localStorage.getItem(LOCALE_STORAGE_KEY) || localStorage.getItem('thinrule_board_locale_v1') || ''
    )
      .trim()
      .toLowerCase();
    if (BOARD_LOCALE_CODES.has(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function saveLocale(code) {
  const clean = BOARD_LOCALE_CODES.has(code) ? code : 'en';
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, clean);
  } catch {
    // ignore storage errors
  }
  try {
    document.documentElement.lang = clean;
  } catch {
    // ignore
  }
  return clean;
}

export function getLocaleMeta(code) {
  return BOARD_LOCALES.find((l) => l.code === code) || BOARD_LOCALES[0];
}

export function translatePhrase(rawText, locale) {
  const clean = String(rawText || '').trim();
  if (!clean) return rawText;
  const entry = phraseLookup.get(clean);
  if (entry) {
    if (locale === 'en') {
      return entry.en ? rawText.replace(clean, entry.en) : rawText;
    }
    const translated = entry[locale];
    if (translated) return rawText.replace(clean, translated);
  }
  if (locale === 'en') return rawText;
  for (let i = 0; i < DYNAMIC_RULES.length; i += 1) {
    const rule = DYNAMIC_RULES[i];
    const m = clean.match(rule.re);
    if (m) {
      const out = rule.fn(locale, m);
      if (out) return rawText.replace(clean, out);
    }
  }
  return rawText;
}

const SKIP_SELECTOR =
  'iframe, script, style, code, pre, .reply-body, .thread-title, .all-comment-text, .spec-md, .rail-screen-title, .map-card-title, .lang-pop-native, .brain-bench-pill, [data-i18n-skip]';

/**
 * Fast O(N) DOM UI chrome translator (< 2ms).
 * Never mutates user comments, specs, screen titles, or iframes.
 * Even in 'en', normalizes legacy Russian catalog state labels (e.g. "Заполнен" -> "Populated").
 */
export function applyBoardI18n(rootEl, locale) {
  if (!rootEl) return;
  const loc = BOARD_LOCALE_CODES.has(locale) ? locale : 'en';

  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node || !node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest(SKIP_SELECTOR) && !parent.closest('[data-i18n-chrome]')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let node;
  while ((node = walker.nextNode())) {
    const orig = node.nodeValue;
    const next = translatePhrase(orig, loc);
    if (next !== orig) node.nodeValue = next;
  }

  // Translate placeholders on UI inputs (except comment reply textareas if custom)
  const inputs = rootEl.querySelectorAll('input[placeholder], textarea[placeholder]');
  for (let i = 0; i < inputs.length; i += 1) {
    const el = inputs[i];
    const ph = el.getAttribute('placeholder');
    if (!ph) continue;
    const next = translatePhrase(ph, loc);
    if (next !== ph) el.setAttribute('placeholder', next);
  }
}
