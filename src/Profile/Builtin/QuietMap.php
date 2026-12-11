<?php

namespace Klxm\Maps\Profile\Builtin;

use Klxm\Maps\AsMapsProfile;
use Klxm\Maps\MapsProfile;
use Klxm\Maps\MapsProfileBuilder;
use Override;

/** Calm teaser map: light style, no buttons, not draggable */
#[AsMapsProfile('maps.quiet', label: 'translate:maps_profile_builtin_quiet', description: 'translate:maps_profile_builtin_quiet_desc', priority: 30)]
final class QuietMap implements MapsProfile
{
    #[Override]
    public function configure(MapsProfileBuilder $p): void
    {
        $p->style('positron')->height(300)->interactive(false)->attr('no-navigation');
    }
}
