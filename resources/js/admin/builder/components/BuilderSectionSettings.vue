<template>
    <div class="space-y-4">
        <div v-if="panel === 'content'" class="vc-builder-form-section">
            <div class="vc-builder-field-hint">
                Section content is arranged directly on the canvas. Use this panel to adjust the section surface, spacing and technical hooks.
            </div>

            <div v-if="presets.length" class="mt-4 space-y-3">
                <div class="vc-builder-form-title">Section presets</div>
                <div class="grid gap-3">
                    <button
                        v-for="preset in presets"
                        :key="preset.id"
                        type="button"
                        class="vc-builder-template-card text-left"
                        @click="applyPreset(preset)"
                    >
                        <span class="block text-sm font-semibold text-[var(--vc-text)]">{{ preset.label }}</span>
                        <span class="mt-1 block text-xs text-[var(--vc-text-soft)]">{{ preset.description }}</span>
                    </button>
                </div>
            </div>
        </div>

        <template v-if="panel === 'all' || panel === 'style'">
            <div class="vc-builder-form-section">
                <div class="vc-builder-form-title">Surface</div>
                <div v-if="isResponsive" class="vc-builder-device-note">
                    <span>Настройки для «{{ deviceLabel }}»</span>
                    <button v-if="hasDeviceOverride" type="button" class="vc-builder-chip" @click="clearDeviceOverride">Сбросить</button>
                </div>
                <div v-if="surfaceTokens.length" class="mb-4">
                    <div class="vc-builder-field">
                        <label>Surface tokens</label>
                        <div class="flex flex-wrap gap-2">
                            <button
                                v-for="token in surfaceTokens"
                                :key="token.id"
                                type="button"
                                class="vc-builder-chip"
                                :class="{ 'vc-builder-chip-active': backgroundValue === token.color || (!backgroundValue && token.color === 'transparent') }"
                                @click="applySurfaceToken(token)"
                            >
                                {{ token.label }}
                            </button>
                        </div>
                    </div>
                </div>
                <div class="vc-builder-field">
                    <label>Background color</label>
                    <div class="vc-builder-inline-actions">
                        <div class="vc-builder-swatch-row">
                            <div class="vc-builder-swatch">
                                <input :value="backgroundValue || '#ffffff'" type="color" @input="setField('background_color', $event.target.value)">
                            </div>
                            <span class="vc-builder-field-hint">{{ backgroundValue || 'transparent' }}</span>
                        </div>

                        <button
                            v-if="backgroundValue"
                            type="button"
                            class="text-xs font-semibold text-[var(--vc-danger)]"
                            @click="setField('background_color', null)"
                        >
                            Clear
                        </button>
                    </div>
                </div>
            </div>

                            <div class="vc-builder-form-section">
                    <div class="vc-builder-form-title">Spacing</div>
                    <div v-if="isResponsive" class="vc-builder-device-note">
                        <span>Отступы для «{{ deviceLabel }}»</span>
                        <button v-if="hasDeviceOverride" type="button" class="vc-builder-chip" @click="clearDeviceOverride">Сбросить</button>
                    </div>
                    <div class="vc-builder-field">
                        <label>Top padding</label>
                        <input
                            :value="paddingTop"
                            type="range"
                            min="0"
                            max="160"
                            class="vc-builder-range w-full"
                            @input="setField('padding_top', Number($event.target.value))"
                        >
                        <span class="vc-builder-range-value">{{ paddingTop }}px</span>
                    </div>
                    <div class="vc-builder-field">
                        <label>Bottom padding</label>
                        <input
                            :value="paddingBottom"
                            type="range"
                            min="0"
                            max="160"
                            class="vc-builder-range w-full"
                            @input="setField('padding_bottom', Number($event.target.value))"
                        >
                        <span class="vc-builder-range-value">{{ paddingBottom }}px</span>
                    </div>
                </div>
        </template>

        <template v-if="panel === 'all' || panel === 'advanced'">
            <div class="vc-builder-form-section">
                <div class="vc-builder-form-title">Advanced</div>
                <div class="vc-builder-field">
                    <label>CSS class</label>
                    <input
                        v-model="localSettings.css_class"
                        type="text"
                        placeholder="for example hero-section"
                        class="vc-input"
                    >
                </div>
            </div>
        </template>
    </div>
</template>

<script>
export default {
    name: 'BuilderSectionSettings',
    props: {
        settings: {
            type: Object,
            default: () => ({}),
        },
        config: {
            type: Object,
            default: () => ({}),
        },
        panel: {
            type: String,
            default: 'all',
        },
        device: {
            type: String,
            default: 'desktop',
        },
    },
    emits: ['update'],
    data() {
        return {
            localSettings: this.cloneSettings(this.settings),
            syncingFromProps: false,
            emitTimer: null,
        };
    },
    computed: {
        isResponsive() {
            return this.device !== 'desktop';
        },
        deviceLabel() {
            return { tablet: 'Планшет', mobile: 'Телефон' }[this.device] || this.device;
        },
        deviceOverride() {
            return this.localSettings.responsive?.[this.device] || {};
        },
        hasDeviceOverride() {
            return Object.keys(this.deviceOverride).length > 0;
        },
        paddingTop() {
            return this.resolveValue('padding_top');
        },
        paddingBottom() {
            return this.resolveValue('padding_bottom');
        },
        backgroundValue() {
            return this.resolveValue('background_color');
        },
        presets() {
            return Array.isArray(this.config?.presets) ? this.config.presets : [];
        },
        surfaceTokens() {
            return Array.isArray(this.config?.surface_tokens) ? this.config.surface_tokens : [];
        },
        defaultSettings() {
            return {
                padding_top: 16,
                padding_bottom: 16,
                background_color: null,
                ...(this.config?.default_settings || {}),
            };
        },
    },
    watch: {
        settings: {
            deep: true,
            immediate: true,
            handler(newSettings) {
                if (newSettings === this.localSettings) {
                    return;
                }
                if (this.emitTimer) {
                    clearTimeout(this.emitTimer);
                    this.emitTimer = null;
                }
                this.syncingFromProps = true;
                this.localSettings = this.cloneSettings(newSettings);
                this.$nextTick(() => {
                    this.syncingFromProps = false;
                });
            },
        },
        localSettings: {
            deep: true,
            handler() {
                if (this.syncingFromProps) {
                    return;
                }
                this.scheduleSettingsUpdate();
            },
        },
    },
    beforeUnmount() {
        if (!this.emitTimer) {
            return;
        }

        clearTimeout(this.emitTimer);
        this.emitTimer = null;
        this.emitSettingsUpdate();
    },
    methods: {
        cloneSettings(settings) {
            const source = settings || {};

            return {
                ...source,
                responsive: JSON.parse(JSON.stringify(source.responsive || {})),
            };
        },
        resolveValue(field) {
            if (this.isResponsive) {
                const override = this.deviceOverride[field];

                if (override !== undefined && override !== null) {
                    return override;
                }
            }

            if (field === 'padding_top' || field === 'padding_bottom') {
                return this.localSettings[field] ?? this.defaultSettings[field] ?? 16;
            }

            return this.localSettings[field] ?? null;
        },
        setField(field, value) {
            if (! this.isResponsive) {
                this.localSettings = {
                    ...this.localSettings,
                    [field]: value,
                };
                return;
            }

            const responsive = { ...(this.localSettings.responsive || {}) };
            const overrides = { ...(responsive[this.device] || {}) };

            if (value === null || value === undefined || value === '') {
                delete overrides[field];
            } else {
                overrides[field] = value;
            }

            if (Object.keys(overrides).length) {
                responsive[this.device] = overrides;
            } else {
                delete responsive[this.device];
            }

            this.localSettings = {
                ...this.localSettings,
                responsive,
            };
        },
        clearDeviceOverride() {
            const responsive = { ...(this.localSettings.responsive || {}) };
            delete responsive[this.device];
            this.localSettings = {
                ...this.localSettings,
                responsive,
            };
        },
        scheduleSettingsUpdate() {
            if (this.syncingFromProps) {
                return;
            }

            if (this.emitTimer) {
                clearTimeout(this.emitTimer);
            }

            this.emitTimer = setTimeout(() => {
                this.emitTimer = null;
                this.emitSettingsUpdate();
            }, 120);
        },
        emitSettingsUpdate() {
            if (this.syncingFromProps) {
                return;
            }

            this.$emit('update', this.localSettings);
        },
        applyPreset(preset) {
            this.localSettings = {
                ...this.defaultSettings,
                ...this.localSettings,
                ...(preset?.settings || {}),
            };
        },
        applySurfaceToken(token) {
            this.setField('background_color', token?.color === 'transparent' ? null : token?.color);
        },
    },
};
</script>
