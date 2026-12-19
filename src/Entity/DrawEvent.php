<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'draw_events')]
class DrawEvent
{
    #[ORM\Id]
    #[ORM\ManyToOne(targetEntity: ChessMatch::class)]
    #[ORM\JoinColumn(name: 'match_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    public ?ChessMatch $match = null;

    #[ORM\Id]
    #[ORM\Column(name: 'event_number', type: 'smallint', options: ['unsigned' => true])]
    public int $eventNumber = 0;

    #[ORM\Column(type: 'string', length: 8, columnDefinition: "ENUM('offer', 'accept', 'decline') NOT NULL")]
    public string $kind = '';

    #[ORM\Column(name: 'by_color', type: 'string', length: 5, columnDefinition: "ENUM('white', 'black') NOT NULL")]
    public string $byColor = '';

    #[ORM\Column(name: 'after_move_number', type: 'smallint', options: ['unsigned' => true])]
    public int $afterMoveNumber = 0;

    #[ORM\Column(name: 'created_at', type: 'datetime_immutable', columnDefinition: 'DATETIME(3) NOT NULL')]
    public ?\DateTimeImmutable $createdAt = null;
}
