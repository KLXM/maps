<?php

namespace Klxm\Maps\Profile;

use Override;
use Redaxo\Core\Form\ChoiceProvider;
use Redaxo\Core\Translation\I18n;

/** Map profiles as choices: #[Choice('Profil', choices: new ProfileChoices())]; withNone: first entry "no profile" ('') */
final readonly class ProfileChoices implements ChoiceProvider
{
    public function __construct(
        public bool $withNone = true,
    ) {}

    #[Override]
    public function choices(): array
    {
        return ($this->withNone ? ['' => I18n::rawMsg('maps_profile_none')] : []) + Profiles::choices();
    }
}
