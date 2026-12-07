var move = {
    // Path colours by role
    colours: {
        harvester: '#ffaa00',
        carrier: '#ffffff',
        upgrader: '#00aaff',
        builder: '#ffff00',
        repairer: '#00ff00',
        soldier: '#ff0000',
        healer: '#ff66cc',
        scout: '#00ffff',
        entourage: '#ff00ff',
        all_rounder: '#aaaaaa'
    },

    visualize: true,   // set to false to turn all path lines off (saves CPU)

    // Behaves like creep.moveTo(target), plus path lines. A range is only passed if one was given.
    to: function(creep, target, range){
        if(!creep || typeof creep.moveTo != 'function'){
            console.log('move.to: first argument is not a creep');
            return ERR_INVALID_TARGET;
        }

        var options = {};

        if(range && typeof range == 'object') options = _.clone(range);   // old options object
        else if(range !== undefined) options.range = range;

        if(this.visualize && !options.visualizePathStyle){
            options.visualizePathStyle = {
                stroke: this.colours[creep.memory.role] || '#ffffff',
                opacity: 0.6,
                lineStyle: 'dashed'
            };
        }

        return creep.moveTo(target, options);
    }
};

module.exports = move;