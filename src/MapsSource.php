<?php

namespace Klxm\Maps;

/** Place source from code – registered with #[AsMapsSource('name')] */
interface MapsSource
{
    /** Table, field mapping and conditions of the source */
    public function configure(MapsSourceBuilder $s): void;
}
