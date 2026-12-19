<?php

namespace Klxm\Maps\Backend;

use Redaxo\Core\Filesystem\Url;
use Redaxo\Core\Security\CsrfToken;
use Redaxo\Core\Translation\I18n;
use Redaxo\Core\View\Component\Section;
use Redaxo\Core\View\Html;

use function Redaxo\Core\View\escape;

/**
 * Small markup helpers for the backend pages – only components and classes of the REDAXO core (rex-field, rex-input,
 * rex-check, rex-button, rex-grid, Section). Every method returns escaped HTML.
 */
final class Ui
{
    /** Text of the addon, placeholders {0}, {1} … replaced and escaped */
    public static function t(string $key, string|int ...$args): string
    {
        return escape(self::raw($key, ...$args));
    }

    public static function raw(string $key, string|int ...$args): string
    {
        $r = [];
        foreach (array_values($args) as $i => $a) {
            $r['{' . $i . '}'] = (string) $a;
        }

        return strtr(I18n::rawMsg($key), $r);
    }

    /** @param array<string, string|int|bool|null> $attrs */
    public static function attrs(array $attrs): string
    {
        $out = '';
        foreach ($attrs as $k => $v) {
            if (null === $v || false === $v) {
                continue;
            }
            $out .= ' ' . escape($k) . (true === $v ? '' : '="' . escape((string) $v) . '"');
        }

        return $out;
    }

    /** Form row of the core: label, control, note */
    public static function field(string $label, string $control, string $id = '', string $note = ''): string
    {
        if ('' !== $note && '' !== $id) {
            $control = (string) preg_replace('~(<(?:input|select|textarea)\b[^>]*\bid="' . preg_quote(escape($id), '~') . '")~', '$1 aria-describedby="' . escape($id) . '-note"', $control, 1);
        }

        return '<div class="rex-field">'
            . ('' !== $label ? '<div class="rex-field-label">' . ('' !== $id ? '<label for="' . escape($id) . '">' . $label . '</label>' : $label) . '</div>' : '')
            . '<div class="rex-field-control">' . $control
            . ('' !== $note ? '<p class="rex-field-note"' . ('' !== $id ? ' id="' . escape($id) . '-note"' : '') . '>' . $note . '</p>' : '')
            . '</div></div>';
    }

    public static function input(string $name, string $value, string $id = '', array $attrs = []): string
    {
        return '<input class="rex-input"' . self::attrs(['id' => '' !== $id ? $id : null, 'name' => $name, 'value' => $value] + $attrs + ['type' => 'text']) . '>';
    }

    /** @param array<string, string> $options value => label (unescaped) */
    public static function select(string $name, array $options, string $selected, string $id = '', array $attrs = []): string
    {
        $html = '';
        foreach ($options as $v => $l) {
            $html .= '<option value="' . escape((string) $v) . '"' . ((string) $v === $selected ? ' selected' : '') . '>' . escape($l) . '</option>';
        }

        return '<select class="rex-input"' . self::attrs(['id' => '' !== $id ? $id : null, 'name' => $name] + $attrs) . '>' . $html . '</select>';
    }

    /** Checkbox in its label (core: .rex-check); $label is HTML */
    public static function check(string $name, bool $on, string $label, array $attrs = []): string
    {
        return '<div class="rex-check"><label><input type="checkbox"' . self::attrs(['name' => $name, 'value' => '1', 'checked' => $on] + $attrs) . '> ' . $label . '</label></div>';
    }

    /** Radio in its label (core: .rex-check); $label is HTML */
    public static function radio(string $name, string $value, bool $on, string $label, array $attrs = []): string
    {
        return '<div class="rex-check"><label><input type="radio"' . self::attrs(['name' => $name, 'value' => $value, 'checked' => $on] + $attrs) . '> ' . $label . '</label></div>';
    }

    /** POST form to the current page with CSRF token and action */
    public static function form(CsrfToken $csrf, string $func, string $inner, array $attrs = []): string
    {
        return '<form method="post"' . self::attrs(['action' => Url::currentBackendPage()] + $attrs) . '>' . $csrf->getHiddenField()
            . '<input type="hidden" name="func" value="' . escape($func) . '">' . $inner . '</form>';
    }

    public static function button(string $label, string $variant = '', array $attrs = []): string
    {
        return '<button class="rex-button"' . self::attrs(['type' => 'submit', 'data-variant' => '' !== $variant ? $variant : null] + $attrs) . '>' . $label . '</button>';
    }

    /** "1,5 MB" */
    public static function bytes(int $bytes): string
    {
        return match (true) {
            $bytes >= 1_073_741_824 => number_format($bytes / 1_073_741_824, 2, ',', '.') . ' GB',
            $bytes >= 1_048_576 => number_format($bytes / 1_048_576, 1, ',', '.') . ' MB',
            default => number_format($bytes / 1024, 0, ',', '.') . ' KB',
        };
    }

    /** $body is HTML */
    public static function section(string $title, string $body, bool $collapsible = false, bool $collapsed = false, string $options = ''): string
    {
        return (string) new Section(title: $title, body: Html::raw($body), options: Html::raw($options), collapsible: $collapsible, collapsed: $collapsed)->render();
    }
}
