<?php

namespace Klxm\Maps\Source;

use Override;
use Redaxo\Core\Form\ChoiceProvider;
use Redaxo\Core\Translation\I18n;

/** Place sources as choices: #[Choice('Orte', choices: new SourceChoices())]; withNone: first entry "none" ('') */
final readonly class SourceChoices implements ChoiceProvider
{
    public function __construct(
        public bool $withNone = true,
    ) {}

    #[Override]
    public function choices(): array
    {
        return ($this->withNone ? ['' => I18n::rawMsg('maps_source_none')] : []) + Sources::choices();
    }
}
