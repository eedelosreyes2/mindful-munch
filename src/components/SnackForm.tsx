import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StyleSheet,
  Platform,
  Keyboard,
  Modal,
  ScrollView,
  StyleProp,
  ViewStyle,
  useColorScheme,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from './DateTimePicker';
import { Feather } from '@expo/vector-icons';
import { ThemeColors, useTheme } from '../theme/colors';
import { notify } from '../lib/notify';
import { isDesktopWeb } from '../theme/layout';
import { REASON_TAGS, REASON_LABELS, ReasonTag } from '../types/snack';

function formatWhen(date: Date): string {
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (isToday) return time;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const dayLabel =
    date.toDateString() === yesterday.toDateString()
      ? 'Yesterday'
      : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${dayLabel}, ${time}`;
}

// Matches at the start of the text or of a word come before matches mid-word.
function matchSuggestions(options: string[], query: string, limit = 4): string[] {
  const matches = options.filter((option) => {
    const lower = option.toLowerCase();
    return lower !== query && lower.includes(query);
  });
  const startsWord = (option: string) => {
    const lower = option.toLowerCase();
    return lower.startsWith(query) || lower.includes(` ${query}`);
  };
  return [...matches.filter(startsWord), ...matches.filter((o) => !startsWord(o))].slice(0, limit);
}

export interface SnackFormValues {
  text: string;
  reason?: ReasonTag;
  timestamp: number;
}

interface Props {
  initialText?: string;
  initialReason?: ReasonTag;
  initialTimestamp?: number;
  startWithCustomTime?: boolean;
  submitLabel: string;
  onSubmit: (values: SnackFormValues) => void | Promise<void>;
  resetAfterSubmit?: boolean;
  autoFocus?: boolean;
  quickSelectOptions?: string[];
  onRemoveQuickSelectOption?: (text: string) => void;
  suggestionOptions?: string[];
  onPickerVisibilityChange?: (visible: boolean) => void;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  pinSubmit?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export default function SnackForm({
  initialText = '',
  initialReason,
  initialTimestamp,
  startWithCustomTime = false,
  submitLabel,
  onSubmit,
  resetAfterSubmit = false,
  autoFocus = false,
  quickSelectOptions = [],
  onRemoveQuickSelectOption,
  suggestionOptions = [],
  onPickerVisibilityChange,
  header,
  footer,
  pinSubmit = false,
  contentStyle,
}: Props) {
  const colors = useTheme();
  const styles = getStyles(colors);
  const isDark = useColorScheme() === 'dark';

  const [text, setText] = useState(initialText);
  const [selectedReason, setSelectedReason] = useState<ReasonTag | undefined>(initialReason);
  const [loggedAt, setLoggedAt] = useState(() => new Date(initialTimestamp ?? Date.now()));
  const [isCustomTime, setIsCustomTime] = useState(startWithCustomTime);
  const [activePicker, setActivePicker] = useState<'date' | 'time' | 'datetime' | null>(null);
  const [showReasonPrompt, setShowReasonPrompt] = useState(false);
  const [suggestionsDismissed, setSuggestionsDismissed] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);

  const query = text.trim().toLowerCase();
  const suggestions =
    query && inputFocused && !suggestionsDismissed
      ? matchSuggestions(suggestionOptions, query)
      : [];

  const pickText = (option: string) => {
    Keyboard.dismiss();
    setText(option);
    setSuggestionsDismissed(true);
  };

  const handleChangeText = (value: string) => {
    setText(value);
    setSuggestionsDismissed(false);
  };

  useEffect(() => {
    onPickerVisibilityChange?.(activePicker !== null);
  }, [activePicker]);

  const openTimePicker = () => {
    Keyboard.dismiss();
    if (!isCustomTime) setLoggedAt(new Date());
    setActivePicker(Platform.OS === 'android' ? 'date' : 'datetime');
  };

  const handlePickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setActivePicker(null);
    if (event.type !== 'set' || !selected) return;

    if (activePicker === 'date') {
      const combined = new Date(selected);
      combined.setHours(loggedAt.getHours(), loggedAt.getMinutes());
      setLoggedAt(combined);
      setIsCustomTime(true);
      setActivePicker('time');
      return;
    }

    const clamped = selected.getTime() > Date.now() ? new Date() : selected;
    setLoggedAt(clamped);
    setIsCustomTime(true);
  };

  const resetToNow = () => {
    setLoggedAt(new Date());
    setIsCustomTime(false);
  };

  const submit = async () => {
    try {
      await onSubmit({
        text: text.trim(),
        reason: selectedReason,
        timestamp: isCustomTime ? loggedAt.getTime() : Date.now(),
      });
    } catch (err) {
      console.error('Failed to save snack', err);
      notify("Couldn't save", 'Check your connection and try again.');
      return;
    }

    setActivePicker(null);

    if (resetAfterSubmit) {
      setText('');
      setSelectedReason(undefined);
      resetToNow();
    }
  };

  const handleSubmit = () => {
    if (!text.trim()) return;

    if (!selectedReason) {
      setShowReasonPrompt(true);
      return;
    }

    submit();
  };

  const handleLogAnyway = () => {
    setShowReasonPrompt(false);
    submit();
  };

  const dismissPicker = () => {
    Keyboard.dismiss();
    if (activePicker) setActivePicker(null);
  };

  const fields = (
    <>
      {quickSelectOptions.length > 0 && (
        <>
          <Text style={styles.subheading}>Recent</Text>
          <View style={styles.quickSelectRow}>
            {quickSelectOptions.map((option) => (
              <View key={option} style={styles.quickSelectChip}>
                <TouchableOpacity onPress={() => pickText(option)}>
                  <Text style={styles.quickSelectText}>{option}</Text>
                </TouchableOpacity>
                {onRemoveQuickSelectOption && (
                  <TouchableOpacity
                    style={styles.quickSelectRemove}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    onPress={() => onRemoveQuickSelectOption(option)}
                  >
                    <Feather name="x" size={12} color={colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        </>
      )}

      <View style={styles.inputBlock}>
        <View style={styles.inputWrapper}>
          <TextInput
            style={styles.input}
            placeholder="Cookie, chips, leftovers…"
            placeholderTextColor={colors.textMuted}
            value={text}
            onChangeText={handleChangeText}
            returnKeyType="done"
            onSubmitEditing={Platform.OS === 'web' ? handleSubmit : Keyboard.dismiss}
            autoFocus={autoFocus}
            onFocus={() => setInputFocused(true)}
            // Web blurs the input before a suggestion's press lands, so the list waits a moment to close.
            onBlur={() => setTimeout(() => setInputFocused(false), 200)}
            onKeyPress={(e) => {
              if (e.nativeEvent.key === 'Escape') setSuggestionsDismissed(true);
            }}
          />
          {text.length > 0 && (
            <TouchableOpacity style={styles.clearButton} onPress={() => setText('')}>
              <Feather name="x" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        {suggestions.length > 0 && (
          <View style={styles.suggestionList}>
            {suggestions.map((option, i) => (
              <TouchableOpacity
                key={option}
                style={[styles.suggestionRow, i > 0 && styles.suggestionRowDivider]}
                onPress={() => pickText(option)}
              >
                <Text style={styles.suggestionText}>{option}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <Text style={styles.subheading}>Why? (optional)</Text>
      <View style={styles.tagRow}>
        {REASON_TAGS.map((tag) => {
          const isSelected = selectedReason === tag;
          return (
            <TouchableOpacity
              key={tag}
              onPress={() => {
                Keyboard.dismiss();
                setSelectedReason(isSelected ? undefined : tag);
              }}
              style={[
                styles.tagChip,
                {
                  backgroundColor: isSelected
                    ? colors.reasonColors[tag]
                    : colors.reasonColorsMuted[tag],
                },
              ]}
            >
              <Text
                style={[styles.tagText, { color: isSelected ? colors.onAccent : colors.textSecondary }]}
              >
                {REASON_LABELS[tag]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.subheading}>When?</Text>
      <View style={styles.whenRow}>
        <TouchableOpacity style={styles.whenChip} onPress={openTimePicker}>
          <Text style={styles.whenChipText}>{isCustomTime ? formatWhen(loggedAt) : 'Now'}</Text>
        </TouchableOpacity>
        {isCustomTime && (
          <TouchableOpacity onPress={resetToNow}>
            <Text style={styles.whenResetText}>Reset to now</Text>
          </TouchableOpacity>
        )}
      </View>

      {activePicker && (
        <View style={Platform.OS !== 'android' ? styles.pickerContainer : undefined}>
          <DateTimePicker
            value={loggedAt}
            mode={activePicker}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            themeVariant={isDark ? 'dark' : 'light'}
            maximumDate={new Date()}
            onChange={handlePickerChange}
          />
          {Platform.OS !== 'android' && (
            <TouchableOpacity style={styles.pickerDoneButton} onPress={() => setActivePicker(null)}>
              <Text style={styles.pickerDoneText}>Done</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </>
  );

  const submitButton = (
    <TouchableOpacity
      style={[
        styles.submitButton,
        pinSubmit && styles.submitButtonPinned,
        !text.trim() && styles.submitButtonDisabled,
      ]}
      onPress={handleSubmit}
      disabled={!text.trim()}
    >
      <Text style={styles.submitButtonText}>{submitLabel}</Text>
    </TouchableOpacity>
  );

  const reasonPrompt = (
    <Modal
      visible={showReasonPrompt}
      transparent
      animationType="fade"
      onRequestClose={() => setShowReasonPrompt(false)}
    >
      <View style={styles.promptBackdrop}>
        <View style={styles.promptCard}>
          <Text style={styles.promptTitle}>Log without a reason?</Text>
          <TouchableOpacity
            style={styles.promptPrimaryButton}
            onPress={() => setShowReasonPrompt(false)}
          >
            <Text style={styles.promptPrimaryButtonText}>Add a reason</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.promptSecondaryButton} onPress={handleLogAnyway}>
            <Text style={styles.promptSecondaryText}>Log anyway</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  const dismissArea = (content: React.ReactNode) => (
    <TouchableWithoutFeedback
      onPress={dismissPicker}
      accessible={false}
      disabled={Platform.OS === 'web'}
    >
      <View>{content}</View>
    </TouchableWithoutFeedback>
  );

  if (pinSubmit) {
    const actions = (
      <View style={isDesktopWeb ? styles.inlineActions : styles.pinnedActions}>
        {submitButton}
        {footer}
      </View>
    );

    return (
      <View style={styles.pinnedRoot}>
        <ScrollView
          style={styles.pinnedRoot}
          contentContainerStyle={contentStyle}
          keyboardShouldPersistTaps="handled"
        >
          {dismissArea(
            <>
              {header}
              {fields}
            </>
          )}
          {isDesktopWeb && actions}
        </ScrollView>
        {!isDesktopWeb && actions}
        {reasonPrompt}
      </View>
    );
  }

  return dismissArea(
    <>
      {header}
      {fields}
      {submitButton}
      {footer}
      {reasonPrompt}
    </>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    quickSelectRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 16,
    },
    quickSelectChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceMuted,
      paddingLeft: 14,
      paddingRight: 10,
      paddingVertical: 8,
      borderRadius: 16,
    },
    quickSelectRemove: {
      marginLeft: 6,
    },
    quickSelectText: {
      fontSize: 13,
      color: colors.textPrimary,
    },
    inputBlock: {
      marginBottom: 32,
      zIndex: 1,
    },
    inputWrapper: {
      position: 'relative',
    },
    suggestionList: {
      position: 'absolute',
      top: '100%',
      left: 0,
      right: 0,
      marginTop: 6,
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      overflow: 'hidden',
    },
    suggestionRow: {
      paddingHorizontal: 18,
      paddingVertical: 12,
    },
    suggestionRowDivider: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    suggestionText: {
      fontSize: 15,
      color: colors.textPrimary,
    },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      paddingLeft: 18,
      paddingRight: 44,
      paddingVertical: 16,
      fontSize: 17,
      color: colors.textPrimary,
    },
    clearButton: {
      position: 'absolute',
      right: 18,
      top: 0,
      bottom: 0,
      justifyContent: 'center',
    },
    subheading: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 12,
    },
    tagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 28,
    },
    tagChip: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 20,
    },
    tagText: {
      fontSize: 14,
      fontWeight: '500',
    },
    whenRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      marginBottom: 24,
    },
    whenChip: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 20,
    },
    whenChipText: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    whenResetText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    pickerContainer: {
      marginBottom: 16,
      alignItems: 'flex-end',
    },
    pickerDoneButton: {
      paddingHorizontal: 16,
      paddingVertical: 6,
    },
    pickerDoneText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: 14,
      paddingVertical: 16,
      alignItems: 'center',
      marginBottom: 24,
    },
    submitButtonPinned: {
      marginBottom: 16,
    },
    pinnedRoot: {
      flex: 1,
    },
    pinnedActions: {
      paddingHorizontal: 24,
      paddingTop: 12,
      paddingBottom: 32,
    },
    inlineActions: {
      paddingTop: 12,
    },
    submitButtonDisabled: {
      opacity: 0.35,
    },
    submitButtonText: {
      color: colors.onAccent,
      fontSize: 16,
      fontWeight: '600',
    },
    promptBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 40,
    },
    promptCard: {
      width: '100%',
      maxWidth: 340,
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 24,
      alignItems: 'stretch',
    },
    promptTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: 20,
    },
    promptPrimaryButton: {
      backgroundColor: colors.accent,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: 'center',
      marginBottom: 14,
    },
    promptPrimaryButtonText: {
      color: colors.onAccent,
      fontSize: 15,
      fontWeight: '600',
    },
    promptSecondaryButton: {
      alignItems: 'center',
    },
    promptSecondaryText: {
      color: colors.textSecondary,
      fontSize: 14,
    },
  });
}
