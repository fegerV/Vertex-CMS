import { ref, computed } from 'vue';

export function useBuilderPersistence({
    page,
    sections,
    csrfToken,
    saveToHistory,
}) {
    let livePreviewController = null;
    let livePreviewSequence = 0;
    let lastPersistedPayload = JSON.stringify({ content: sections.value });
    let lastAutoSavePayload = '';
    let lastLivePreviewPayload = '';
    let baseUpdatedAt = page?.updated_at || null;
    const saving = ref(false);
    const staleConflict = ref(null);
    const showPreview = ref(false);
    const showRevisions = ref(false);
    const previewHtml = ref('');
    const livePreviewDocument = ref('');
    const livePreviewLoading = ref(false);
    const livePreviewError = ref('');
    const previewBreakpoint = ref('100%');
    const autoSaveStatus = ref('saved');
    const revisions = ref([]);

    const parseJsonResponse = async (response) => {
        const payload = await response.text();

        if (!payload) {
            return {};
        }

        try {
            return JSON.parse(payload);
        } catch (error) {
            throw new Error(`Invalid JSON response (${response.status})`);
        }
    };

    const responseErrorMessage = (data, fallback) => {
        const errors = Array.isArray(data?.errors)
            ? data.errors
            : Object.values(data?.errors || {}).flat();

        if (errors.length) {
            return errors.join('\n');
        }

        return data?.message || data?.error || fallback;
    };

    const autoSaveStatusText = computed(() => {
        switch (autoSaveStatus.value) {
            case 'saved':
                return 'Все изменения сохранены';
            case 'saving':
                return 'Сохранение...';
            case 'error':
                return 'Ошибка сохранения';
            case 'conflict':
                return 'Страница изменена другим редактором';
            default:
                return '';
        }
    });

    const syncUpdatedAt = (data) => {
        const next = data?.updated_at || data?.page?.updated_at || null;

        if (next) {
            baseUpdatedAt = next;
        }
    };

    const handleStaleResponse = (response, data) => {
        if (response.status !== 409 && data?.error !== 'stale_page') {
            return false;
        }

        staleConflict.value = {
            message: data?.message || 'Страницу изменил другой редактор.',
            updated_at: data?.updated_at || null,
        };
        autoSaveStatus.value = 'conflict';

        return true;
    };

    const hasPendingChanges = computed(() => JSON.stringify({ content: sections.value }) !== lastPersistedPayload);

    const syncPersistedPayload = (payload = JSON.stringify({ content: sections.value })) => {
        lastPersistedPayload = payload;
        lastAutoSavePayload = lastPersistedPayload;
    };

    const saveContent = async () => {
        if (saving.value) {
            return;
        }

        const payload = JSON.stringify({
            title: page.title,
            content: sections.value,
            create_revision: true,
            expected_updated_at: baseUpdatedAt,
        });

        saving.value = true;
        autoSaveStatus.value = 'saving';
        try {
            const response = await fetch(`/admin/pages/${page.id}/builder/advanced/save`, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                },
                body: payload,
            });
            const data = await parseJsonResponse(response);
            if (response.ok && data.ok) {
                autoSaveStatus.value = 'saved';
                staleConflict.value = null;
                syncUpdatedAt(data);
                syncPersistedPayload();
            } else if (!handleStaleResponse(response, data)) {
                autoSaveStatus.value = 'error';
                const message = responseErrorMessage(data, 'Не удалось сохранить страницу');
                alert(`Ошибка: ${message}`);
            }
        } catch (error) {
            console.error('Save error:', error);
            autoSaveStatus.value = 'error';
            alert('Сетевая ошибка при сохранении');
        } finally {
            saving.value = false;
        }
    };

    const exportCurrentSections = async () => {
        try {
            const response = await fetch('/admin/pages/export-sections', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                },
                body: JSON.stringify({ sections: sections.value }),
            });
            const data = await parseJsonResponse(response);
            if (!data.ok) {
                alert(data.error || 'Не удалось выполнить экспорт');
                return;
            }
            const filename = data.filename || 'vertex-sections.json';
            let copied = false;

            try {
                await navigator.clipboard.writeText(data.export);
                copied = true;
            } catch (clipboardError) {
                copied = false;
            }

            if (copied) {
                alert(`Файл ${filename} скопирован в буфер обмена`);
                return;
            }

            const blob = new Blob([data.export], { type: 'application/json' });
            const downloadUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(downloadUrl);
        } catch (error) {
            console.error('Export error:', error);
            alert(`Ошибка экспорта: ${error.message || 'неизвестная ошибка'}`);
        }
    };

    const importSectionsPrompt = async () => {
        const importData = window.prompt('Вставьте JSON с экспортированными секциями');
        if (!importData) return;

        try {
            const response = await fetch('/admin/pages/import-sections', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                },
                body: JSON.stringify({ import_data: importData, page_id: page.id }),
            });
            const data = await parseJsonResponse(response);
            if (!response.ok || !data.ok) {
                alert(data.error || 'Не удалось импортировать секции');
                return;
            }
            sections.value = data.sections || [];
            saveToHistory('Импорт секций');
        } catch (error) {
            alert('Ошибка импорта');
        }
    };

    const autoSave = async () => {
        const payload = JSON.stringify({ content: sections.value });

        if (saving.value || staleConflict.value || payload === lastAutoSavePayload || payload === lastPersistedPayload) {
            autoSaveStatus.value = staleConflict.value ? 'conflict' : 'saved';
            return;
        }

        autoSaveStatus.value = 'saving';
        try {
            const response = await fetch(`/admin/pages/${page.id}/builder/auto-save`, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                },
                body: JSON.stringify({ content: sections.value, expected_updated_at: baseUpdatedAt }),
            });
            const data = await parseJsonResponse(response);
            if (!response.ok) {
                if (!handleStaleResponse(response, data)) {
                    autoSaveStatus.value = 'error';
                }
                return;
            }
            autoSaveStatus.value = data.ok === false ? 'error' : 'saved';
            if (data.ok !== false) {
                lastAutoSavePayload = payload;
                syncUpdatedAt(data);
                syncPersistedPayload(payload);
            }
        } catch (error) {
            autoSaveStatus.value = 'error';
        }
    };

    const reloadPage = () => {
        window.location.reload();
    };

    const overwriteStale = async () => {
        baseUpdatedAt = staleConflict.value?.updated_at || baseUpdatedAt;
        staleConflict.value = null;

        await saveContent();
    };

    const previewContent = async () => {
        try {
            const response = await fetch(`/admin/pages/${page.id}/builder/preview`, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                },
                body: JSON.stringify({ content: sections.value }),
            });
            const data = await parseJsonResponse(response);
            if (!response.ok || data.ok === false) {
                const message = responseErrorMessage(data, `HTTP ${response.status}`);
                throw new Error(message);
            }
            if (typeof data.html !== 'string') {
                throw new Error('Preview payload is missing html.');
            }
            previewHtml.value = data.html;
            showPreview.value = true;
        } catch (error) {
            console.error('Preview error:', error);
            alert(`Ошибка предпросмотра: ${error.message || 'неизвестная ошибка'}`);
        }
    };

    const refreshLivePreview = async () => {
        const payload = JSON.stringify({ content: sections.value, document: true });

        if (payload === lastLivePreviewPayload && livePreviewDocument.value) {
            livePreviewError.value = '';
            livePreviewLoading.value = false;
            return;
        }

        const sequence = ++livePreviewSequence;
        if (livePreviewController) {
            livePreviewController.abort();
        }
        livePreviewController = new AbortController();
        livePreviewLoading.value = true;
        livePreviewError.value = '';

        try {
            const response = await fetch(`/admin/pages/${page.id}/builder/preview`, {
                method: 'POST',
                signal: livePreviewController.signal,
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                },
                body: payload,
            });
            const data = await parseJsonResponse(response);
            if (!response.ok || data.ok === false || typeof data.document !== 'string') {
                const message = responseErrorMessage(data, `HTTP ${response.status}`);
                throw new Error(message);
            }

            if (sequence !== livePreviewSequence) {
                return;
            }
            livePreviewDocument.value = data.document;
            lastLivePreviewPayload = payload;
        } catch (error) {
            if (error.name === 'AbortError') {
                return;
            }
            console.error('Live preview error:', error);
            livePreviewError.value = error.message || 'Live preview failed';
        } finally {
            if (sequence === livePreviewSequence) {
                livePreviewLoading.value = false;
            }
        }
    };

    const restoreRevision = async (rev) => {
        if (!confirm('Восстановить эту ревизию?')) return;

        try {
            const response = await fetch(`/admin/pages/${page.id}/revisions/${rev.id}/restore`, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                },
            });
            const data = await parseJsonResponse(response);
            if (data.ok) {
                sections.value = data.page.content_json.sections;
                syncPersistedPayload();
                showRevisions.value = false;
                saveToHistory('Восстановление ревизии');
            }
        } catch (error) {
            alert('Ошибка восстановления');
        }
    };

    const applyTemplate = (tpl) => {
        if (!confirm(`Применить шаблон "${tpl.name}"?`)) return;

        fetch(`/admin/pages/${page.id}/builder/template`, {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': csrfToken,
            },
            body: JSON.stringify({ template_id: tpl.id, merge: true }),
        })
            .then(async (response) => {
                const data = await parseJsonResponse(response);
                if (!response.ok || !data.ok) {
                    throw new Error(data.error || 'Не удалось применить шаблон');
                }
                return data;
            })
            .then((data) => {
                sections.value = data.page.content_json.sections;
                syncPersistedPayload();
                saveToHistory('Применение шаблона');
            })
            .catch(() => {
                alert('Ошибка применения шаблона');
            });
    };

    const loadRevisions = async () => {
        try {
            const response = await fetch(`/admin/pages/${page.id}/revisions`, {
                headers: {
                    Accept: 'application/json',
                },
            });
            const data = await parseJsonResponse(response);
            revisions.value = data.data || [];
        } catch (error) {
            console.error('Load revisions error:', error);
        }
    };

    const formatDate = (value) => new Date(value).toLocaleString();
    const countBlocks = (content) => (content?.sections || []).reduce((sum, section) => sum + (section.blocks?.length || 0), 0);

    return {
        saving,
        staleConflict,
        reloadPage,
        overwriteStale,
        showPreview,
        showRevisions,
        previewHtml,
        livePreviewDocument,
        livePreviewLoading,
        livePreviewError,
        previewBreakpoint,
        autoSaveStatus,
        autoSaveStatusText,
        hasPendingChanges,
        revisions,
        saveContent,
        exportCurrentSections,
        importSectionsPrompt,
        autoSave,
        previewContent,
        refreshLivePreview,
        restoreRevision,
        applyTemplate,
        loadRevisions,
        formatDate,
        countBlocks,
    };
}
