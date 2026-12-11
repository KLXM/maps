<?php

namespace Klxm\Maps\Form;

use Klxm\Maps\Maps;
use Override;
use Redaxo\Core\Form\ChoiceProvider;
use Redaxo\Core\Translation\I18n;

/** Themes (built-in and custom) as choices, first entry "no theme": #[Choice('Theme', choices: new ThemeChoices())] */
final readonly class ThemeChoices implements ChoiceProvider
{
    #[Override]
    public function choices(): array
    {
        return ['' => I18n::rawMsg('maps_picker_no_theme')] + Maps::themes();
    }
}
