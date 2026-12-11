<?php

namespace Klxm\Maps\Form;

use Klxm\Maps\Maps;
use Override;
use Redaxo\Core\Form\ChoiceProvider;
use Redaxo\Core\Translation\I18n;

/** Map styles as choices: #[Choice('Stil', choices: new StyleChoices())]; withDefault: first entry "default of the site" ('') */
final readonly class StyleChoices implements ChoiceProvider
{
    public function __construct(
        public bool $withDefault = true,
    ) {}

    #[Override]
    public function choices(): array
    {
        return ($this->withDefault ? ['' => I18n::rawMsg('maps_style_default')] : []) + Maps::styles();
    }
}
