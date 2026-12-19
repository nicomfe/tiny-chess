<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'moves')]
class MatchMove
{
    #[ORM\Id]
    #[ORM\ManyToOne(targetEntity: ChessMatch::class)]
    #[ORM\JoinColumn(name: 'match_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    public ?ChessMatch $match = null;

    #[ORM\Id]
    #[ORM\Column(name: 'move_number', type: 'smallint', options: ['unsigned' => true])]
    public int $moveNumber = 0;

    #[ORM\Column(type: 'string', length: 5)]
    public string $uci = '';

    #[ORM\Column(type: 'string', length: 10)]
    public string $san = '';

    #[ORM\Column(name: 'created_at', type: 'datetime_immutable', columnDefinition: 'DATETIME(3) NOT NULL')]
    public ?\DateTimeImmutable $createdAt = null;
}
